use crate::error::ZkCryptoError;
use bip39::Mnemonic;
use zeroize::Zeroizing;

/// Generates a cryptographically secure 24-word BIP39 recovery phrase.
///
/// This function generates 32 bytes of secure random entropy and creates
/// an enterprise-grade 24-word mnemonic phrase. The resulting phrase is returned
/// as a zeroized byte vector to prevent sensitive strings from persisting in memory.
///
/// # Returns
/// A `Zeroizing<Vec<u8>>` containing the UTF-8 encoded mnemonic phrase.
///
/// # Errors
/// Returns `ZkCryptoError::MnemonicError` if the phrase generation fails.
pub fn generate_phrase() -> Result<Zeroizing<Vec<u8>>, ZkCryptoError> {
    // 32 bytes entropy = 24 words (Enterprise standard)
    let mut entropy = Zeroizing::new([0u8; 32]);
    rand::fill(&mut *entropy);

    let mnemonic = Mnemonic::from_entropy(&*entropy)
        .map_err(|e| ZkCryptoError::MnemonicError(e.to_string()))?;

    let phrase = mnemonic.to_string();
    Ok(Zeroizing::new(phrase.into_bytes()))
} // ==========================================
// TESTS
// ==========================================
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_phrase() {
        let phrase = generate_phrase().unwrap();
        assert!(!phrase.is_empty());
        // 24 words have 23 spaces
        let phrase_str = std::str::from_utf8(&phrase).unwrap();
        assert_eq!(phrase_str.split_whitespace().count(), 24);
    }
}
