use crate::error::ZkCryptoError;
use argon2::{Algorithm, Argon2, Params, Version};
use zeroize::Zeroizing;
/// Derives a strong 256-bit cryptographic key from a password using Argon2id.
///
/// This function uses memory-hard Argon2id (RFC 9106) with parameters designed for
/// security (64 MB memory, 3 iterations, 4 lanes). The derived key is
/// returned in a `Zeroizing` container to ensure memory safety.
///
/// # Arguments
/// * `password` - The user's plaintext password.
/// * `salt` - A cryptographically secure random salt (e.g., 16 bytes).
///
/// # Returns
/// A zeroized 32-byte derived key.
///
/// # Errors
/// Returns `ZkCryptoError::KeyDerivationFailed` if Argon2id fails.
pub fn derive_key(password: &[u8], salt: &[u8]) -> Result<Zeroizing<[u8; 64]>, ZkCryptoError> {
    let mut key = Zeroizing::new([0u8; 64]);
    let params = Params::new(65536, 3, 4, Some(64))
        .map_err(|e| ZkCryptoError::KeyDerivationFailed(e.to_string()))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);

    argon2
        .hash_password_into(password, salt, &mut *key)
        .map_err(|e| ZkCryptoError::KeyDerivationFailed(e.to_string()))?;
    Ok(key)
}

// ==========================================
// TESTS
// ==========================================
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn test_derive_key() {
        let password = b"password";
        let salt = b"salt_for_testing_and_should_be_long_enough";
        let key = derive_key(password, salt).unwrap();
        assert_eq!(key.len(), 64);
    }
}
