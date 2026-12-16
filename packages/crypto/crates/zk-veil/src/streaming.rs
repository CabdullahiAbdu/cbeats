use crate::aes::SecureKey;
use crate::error::ZkCryptoError;
use aes_gcm::{
    Aes256Gcm, Nonce,
    aead::{Aead, KeyInit, Payload},
};
use byteorder::{ByteOrder, LittleEndian};

pub const CHUNK_SIZE: usize = 65536; // 64 KiB

/// State for processing an encrypted audio stream in chunks.
pub struct ChunkEncryptor {
    cipher: Aes256Gcm,
    stream_nonce_prefix: [u8; 8],
    chunk_index: u32,
    base_aad: Vec<u8>,
    is_finished: bool,
}

impl ChunkEncryptor {
    pub fn new(key: &SecureKey, base_aad: &[u8]) -> Result<Self, ZkCryptoError> {
        let cipher =
            Aes256Gcm::new_from_slice(&key.0).map_err(|_| ZkCryptoError::InvalidKeyLength {
                expected: 32,
                got: key.0.len(),
            })?;

        let mut stream_nonce_prefix = [0u8; 8];
        rand::fill(&mut stream_nonce_prefix);

        Ok(Self {
            cipher,
            stream_nonce_prefix,
            chunk_index: 0,
            base_aad: base_aad.to_vec(),
            is_finished: false,
        })
    }

    pub fn stream_nonce_prefix(&self) -> [u8; 8] {
        self.stream_nonce_prefix
    }

    pub fn is_finished(&self) -> bool {
        self.is_finished
    }

    /// Encrypts the next chunk.
    /// The `is_last` flag prevents truncation attacks.
    pub fn encrypt_chunk(&mut self, data: &[u8], is_last: bool) -> Result<Vec<u8>, ZkCryptoError> {
        if self.is_finished {
            return Err(ZkCryptoError::EncryptionFailed(
                "Encryptor is finished".to_string(),
            ));
        }

        // 1. Calculate Nonce: 8 byte prefix + 4 byte counter (Little Endian)
        let mut nonce_bytes = [0u8; 12];
        nonce_bytes[0..8].copy_from_slice(&self.stream_nonce_prefix);
        LittleEndian::write_u32(&mut nonce_bytes[8..12], self.chunk_index);

        let nonce = Nonce::from_slice(&nonce_bytes);

        // 2. Calculate AAD: Base AAD + Chunk Index + is_last
        let mut aad = self.base_aad.clone();
        let mut counter_bytes = [0u8; 4];
        LittleEndian::write_u32(&mut counter_bytes, self.chunk_index);
        aad.extend_from_slice(&counter_bytes);
        aad.push(if is_last { 1 } else { 0 });

        // 3. Encrypt
        let payload = Payload {
            msg: data,
            aad: &aad,
        };

        let ciphertext = self
            .cipher
            .encrypt(nonce, payload)
            .map_err(|e| ZkCryptoError::EncryptionFailed(e.to_string()))?;

        // 4. Increment counter
        if is_last {
            self.is_finished = true;
        } else {
            self.chunk_index = self.chunk_index.checked_add(1).ok_or_else(|| {
                ZkCryptoError::EncryptionFailed("Chunk counter overflow".to_string())
            })?;
        }

        Ok(ciphertext)
    }
}

pub struct ChunkDecryptor {
    cipher: Aes256Gcm,
    stream_nonce_prefix: [u8; 8],
    chunk_index: u32,
    base_aad: Vec<u8>,
    is_finished: bool,
}

impl ChunkDecryptor {
    pub fn new(
        key: &SecureKey,
        stream_nonce_prefix: [u8; 8],
        base_aad: &[u8],
    ) -> Result<Self, ZkCryptoError> {
        let cipher =
            Aes256Gcm::new_from_slice(&key.0).map_err(|_| ZkCryptoError::InvalidKeyLength {
                expected: 32,
                got: key.0.len(),
            })?;

        Ok(Self {
            cipher,
            stream_nonce_prefix,
            chunk_index: 0,
            base_aad: base_aad.to_vec(),
            is_finished: false,
        })
    }

    pub fn is_finished(&self) -> bool {
        self.is_finished
    }

    /// Decrypts the next chunk.
    pub fn decrypt_chunk(
        &mut self,
        ciphertext: &[u8],
        is_last: bool,
    ) -> Result<Vec<u8>, ZkCryptoError> {
        if self.is_finished {
            return Err(ZkCryptoError::DecryptionFailed);
        }

        // 1. Calculate Nonce
        let mut nonce_bytes = [0u8; 12];
        nonce_bytes[0..8].copy_from_slice(&self.stream_nonce_prefix);
        LittleEndian::write_u32(&mut nonce_bytes[8..12], self.chunk_index);

        let nonce = Nonce::from_slice(&nonce_bytes);

        // 2. Calculate AAD
        let mut aad = self.base_aad.clone();
        let mut counter_bytes = [0u8; 4];
        LittleEndian::write_u32(&mut counter_bytes, self.chunk_index);
        aad.extend_from_slice(&counter_bytes);
        aad.push(if is_last { 1 } else { 0 });

        // 3. Decrypt
        let payload = Payload {
            msg: ciphertext,
            aad: &aad,
        };

        let plaintext = self
            .cipher
            .decrypt(nonce, payload)
            .map_err(|_| ZkCryptoError::DecryptionFailed)?;

        // 4. Update state
        if is_last {
            self.is_finished = true;
        } else {
            self.chunk_index = self
                .chunk_index
                .checked_add(1)
                .ok_or(ZkCryptoError::DecryptionFailed)?;
        }

        Ok(plaintext)
    }
}

// ==========================================
// TESTS
// ==========================================
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_streaming_roundtrip() {
        let key = SecureKey([0u8; 32]);
        let base_aad = b"file-123";

        let mut encryptor = ChunkEncryptor::new(&key, base_aad).unwrap();
        let prefix = encryptor.stream_nonce_prefix();

        let chunk1 = encryptor.encrypt_chunk(b"Chunk 1 data", false).unwrap();
        let chunk2 = encryptor.encrypt_chunk(b"Chunk 2 data", true).unwrap();

        let mut decryptor = ChunkDecryptor::new(&key, prefix, base_aad).unwrap();
        let dec1 = decryptor.decrypt_chunk(&chunk1, false).unwrap();
        let dec2 = decryptor.decrypt_chunk(&chunk2, true).unwrap();

        assert_eq!(dec1, b"Chunk 1 data");
        assert_eq!(dec2, b"Chunk 2 data");
    }

    #[test]
    fn test_streaming_reordering_fails() {
        let key = SecureKey([0u8; 32]);
        let base_aad = b"file-123";

        let mut encryptor = ChunkEncryptor::new(&key, base_aad).unwrap();
        let prefix = encryptor.stream_nonce_prefix();

        let _chunk1 = encryptor.encrypt_chunk(b"Chunk 1 data", false).unwrap();
        let chunk2 = encryptor.encrypt_chunk(b"Chunk 2 data", true).unwrap();

        let mut decryptor = ChunkDecryptor::new(&key, prefix, base_aad).unwrap();
        // Attempt to decrypt chunk 2 first (expects index 0, but it is chunk 1!)
        let err = decryptor.decrypt_chunk(&chunk2, false);
        assert!(err.is_err());
    }

    #[test]
    fn test_streaming_truncation_fails() {
        let key = SecureKey([0u8; 32]);
        let base_aad = b"file-123";

        let mut encryptor = ChunkEncryptor::new(&key, base_aad).unwrap();
        let prefix = encryptor.stream_nonce_prefix();

        let chunk1 = encryptor.encrypt_chunk(b"Chunk 1 data", false).unwrap();
        let chunk2 = encryptor.encrypt_chunk(b"Chunk 2 data", false).unwrap();
        // chunk3 is never created (Truncation Attack by cutting off)

        let mut decryptor = ChunkDecryptor::new(&key, prefix, base_aad).unwrap();

        // Chunk 1 is correct (false)
        assert!(decryptor.decrypt_chunk(&chunk1, false).is_ok());

        // Attacker claims chunk 2 is the last one (Truncation!)
        let err = decryptor.decrypt_chunk(&chunk2, true);
        assert!(err.is_err());
    }
}
