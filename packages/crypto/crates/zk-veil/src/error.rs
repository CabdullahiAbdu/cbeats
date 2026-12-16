use thiserror::Error;

/// Central error type for all cryptographic operations
#[derive(Error, Debug)]
pub enum ZkCryptoError {
    #[error("Key derivation failed: {0}")]
    KeyDerivationFailed(String),

    #[error("Encryption failed: {0}")]
    EncryptionFailed(String),

    #[error("Decryption failed (invalid key or corrupt data)")]
    DecryptionFailed,

    #[error("Invalid key length: expected {expected}, got {got}")]
    InvalidKeyLength { expected: usize, got: usize },

    #[error("Mnemonic generation or parsing failed: {0}")]
    MnemonicError(String),
}
