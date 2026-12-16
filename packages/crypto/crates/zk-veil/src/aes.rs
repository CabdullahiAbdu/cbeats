use crate::error::ZkCryptoError;
use aes_gcm::{
    Aes256Gcm, Nonce,
    aead::{Aead, KeyInit, Payload},
};
use zeroize::{Zeroize, ZeroizeOnDrop};

/// A secure wrapper around a 32-byte key that securely zeroizes itself from memory on drop.
#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct SecureKey(pub [u8; 32]);

impl From<[u8; 32]> for SecureKey {
    fn from(bytes: [u8; 32]) -> Self {
        Self(bytes)
    }
}

pub fn encrypt_aes256_gcm(
    key: &SecureKey,
    plaintext: &[u8],
    aad: &[u8],
) -> Result<(Vec<u8>, [u8; 12]), ZkCryptoError> {
    let cipher =
        Aes256Gcm::new_from_slice(&key.0).map_err(|_| ZkCryptoError::InvalidKeyLength {
            expected: 32,
            got: key.0.len(),
        })?;

    let mut nonce = [0u8; 12];
    rand::fill(&mut nonce);

    let payload = Payload {
        msg: plaintext,
        aad,
    };

    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce), payload)
        .map_err(|e| ZkCryptoError::EncryptionFailed(e.to_string()))?;

    Ok((ciphertext, nonce))
}

pub fn decrypt_aes256_gcm(
    key: &SecureKey,
    ciphertext: &[u8],
    nonce: &[u8; 12],
    aad: &[u8],
) -> Result<Vec<u8>, ZkCryptoError> {
    let cipher =
        Aes256Gcm::new_from_slice(&key.0).map_err(|_| ZkCryptoError::InvalidKeyLength {
            expected: 32,
            got: key.0.len(),
        })?;

    let payload = Payload {
        msg: ciphertext,
        aad,
    };

    cipher
        .decrypt(Nonce::from_slice(nonce), payload)
        .map_err(|_| ZkCryptoError::DecryptionFailed)
}

// ==========================================
// TESTS
// ==========================================
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encrypt_decrypt_aes256_gcm() {
        let key = SecureKey([0u8; 32]);
        let plaintext = b"Hello, World!";
        let aad = b"file-uuid-1234";
        let (ciphertext, nonce) = encrypt_aes256_gcm(&key, plaintext, aad).unwrap();
        let decrypted = decrypt_aes256_gcm(&key, &ciphertext, &nonce, aad).unwrap();
        assert_eq!(plaintext, &decrypted[..]);

        // Incorrect AAD must fail
        let bad_aad = b"file-uuid-9999";
        assert!(decrypt_aes256_gcm(&key, &ciphertext, &nonce, bad_aad).is_err());
    }
}
