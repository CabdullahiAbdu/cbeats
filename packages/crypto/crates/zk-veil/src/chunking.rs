use crate::aes::{SecureKey, encrypt_aes256_gcm};
use crate::error::ZkCryptoError;
use fastcdc::v2020::FastCDC;
use hkdf::Hkdf;
use sha2::{Digest, Sha256};

pub enum ChunkingProfile {
    Streaming,
    Versioning,
}

impl ChunkingProfile {
    pub fn params(&self) -> (u32, u32, u32) {
        match self {
            // min: 768KB, avg: 1MB, max: 1.5MB
            ChunkingProfile::Streaming => (768 * 1024, 1024 * 1024, 1536 * 1024),
            // min: 1MB, avg: 2MB, max: 4MB
            ChunkingProfile::Versioning => (1024 * 1024, 2 * 1024 * 1024, 4 * 1024 * 1024),
        }
    }
}

pub struct ProcessedChunk {
    pub ciphertext: Vec<u8>,
    pub plaintext_length: usize,
    pub locator: String,
    pub chunk_dek: Vec<u8>,
}

pub fn chunk_and_encrypt_file(
    bytes: &[u8],
    master_key: &[u8; 32],
    profile: ChunkingProfile,
) -> Result<Vec<ProcessedChunk>, ZkCryptoError> {
    let (min, avg, max) = profile.params();
    let chunker = FastCDC::new(bytes, min as usize, avg as usize, max as usize);

    let mut results = Vec::new();

    for chunk in chunker {
        let chunk_data = &bytes[chunk.offset..chunk.offset + chunk.length];

        // 1. Plaintext Hash H(C_i)
        let mut hasher = Sha256::new();
        hasher.update(chunk_data);
        let hash_ci = hasher.finalize();

        // 2. Derive chunk_dek and chunk_dedup_locator via HKDF
        let hkdf = Hkdf::<Sha256>::new(Some(master_key), &hash_ci);

        let mut chunk_dek_bytes = [0u8; 32];
        hkdf.expand(b"chunk-key-v1", &mut chunk_dek_bytes)
            .map_err(|e| ZkCryptoError::KeyDerivationFailed(e.to_string()))?;

        let mut dedup_locator_bytes = [0u8; 32];
        hkdf.expand(b"chunk-dedup-v1", &mut dedup_locator_bytes)
            .map_err(|e| ZkCryptoError::KeyDerivationFailed(e.to_string()))?;

        let locator = hex::encode(dedup_locator_bytes);

        // 3. Encrypt the chunk
        let secure_key = SecureKey::from(chunk_dek_bytes);
        let (ciphertext, nonce) = encrypt_aes256_gcm(&secure_key, chunk_data, b"")?;

        // Combine nonce (12 bytes) and ciphertext
        let mut combined = Vec::with_capacity(nonce.len() + ciphertext.len());
        combined.extend_from_slice(&nonce);
        combined.extend_from_slice(&ciphertext);

        results.push(ProcessedChunk {
            ciphertext: combined,
            plaintext_length: chunk.length,
            locator,
            chunk_dek: chunk_dek_bytes.to_vec(),
        });
    }

    Ok(results)
}
