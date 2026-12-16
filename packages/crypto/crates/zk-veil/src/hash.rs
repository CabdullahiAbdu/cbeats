/// Calculates the BLAKE3 hash of the given data.
/// Returns the raw 32-byte array.
pub fn hash_blake3(data: &[u8]) -> [u8; 32] {
    *blake3::hash(data).as_bytes()
}

/// Calculates the hash and returns it as a human-readable hex string.
pub fn hash_blake3_hex(data: &[u8]) -> String {
    let hash = hash_blake3(data);
    blake3::Hash::from(hash).to_hex().to_string()
}

// ==========================================
// TESTS
// ==========================================
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hash_blake3_known_answer() {
        // Known Answer Test (KAT): Ensures our crypto computes identical results everywhere.

        let empty_hash = hash_blake3_hex(b"");
        assert_eq!(
            empty_hash,
            "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262"
        );

        let cbeats_hash = hash_blake3_hex(b"cbeats-audio");
        assert_eq!(
            cbeats_hash,
            "f9fc00aa1881449bded6ee05a10e7edc9da191a26634d008938a919a7ce7c8ae"
        );
    }
}
