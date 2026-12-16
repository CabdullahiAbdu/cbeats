# zk-veil

Zero-Knowledge Crypto Suite: End-to-End Encryption with Hybrid Post-Quantum Cryptography.

`zk-veil` is a high-level, memory-safe cryptography suite designed specifically for Zero-Knowledge Web Applications, Desktop Apps, and Cloud backends. It provides strict security guarantees, including zeroization of sensitive boundaries and streaming AEAD with protection against truncation and reordering attacks.

## Features

- **Zero-Knowledge Architecture:** Strict memory zeroization (`zeroize` crate) for all sensitive material (seeds, passwords, keys).
- **Hybrid Post-Quantum Cryptography:** Encapsulates keys using a hybrid approach combining Elliptic-Curve (X25519) and Post-Quantum (ML-KEM-768/Kyber) key exchanges.
- **Streaming AEAD:** Provides Chunked AES-256-GCM encryption with strict monotonic counters and `is_last` flags to cryptographically prevent chunk-reordering and truncation attacks.
- **Enterprise Key Derivation:** Uses Argon2id (RFC 9106) with memory-hard parameters.
- **BIP39 Support:** Generates memory-safe 24-word enterprise recovery seeds.
- **BLAKE3 Hashing:** Fast cryptographic hashing for content-addressing and deduplication locators.

## Threat Model & Scope

### In-Scope (Protected against)
- **Data at Rest Compromise:** Files encrypted with `zk-veil` cannot be decrypted by the storage provider.
- **Network Interception:** Hybrid PQC protects shared secrets even against future quantum computers ("Store Now, Decrypt Later").
- **Malicious Storage Providers (Integrity):** Truncation of files or reordering of file chunks is mathematically prevented by the streaming AEAD scheme.
- **Memory Leaks:** Keys and mnemonics are zeroized from memory immediately after use, reducing the window of vulnerability against memory dumps.

### Out-of-Scope (Not protected against)
- **Compromised End-User Devices:** If the client machine running `zk-veil` is compromised (e.g., via malware or XSS in a browser context), the attacker can extract keys *while* they are in use.
- **Denial of Service (DoS):** `zk-veil` does not prevent a server from deleting or withholding encrypted files.

## Usage

Add `zk-veil` to your `Cargo.toml`:

```toml
[dependencies]
zk-veil = "0.1.0"
```

### Hybrid PQC Key Exchange

```rust
use zk_veil::sharing::{hybrid_encapsulate, hybrid_decapsulate};
use x25519_dalek::{StaticSecret, PublicKey};
use ml_kem::MlKem768;

// Receiver generates keys
let receiver_x25519_sk = StaticSecret::from([1u8; 32]);
let receiver_x25519_pk = PublicKey::from(&receiver_x25519_sk);
let (receiver_mlkem_sk, receiver_mlkem_pk) = MlKem768::generate_keypair();

// Sender encapsulates a final 32-byte shared key
let (sender_pk, ciphertext, final_key_sender) = hybrid_encapsulate(
    &receiver_x25519_pk,
    &receiver_mlkem_pk,
).expect("Failed to encapsulate");

// Receiver decapsulates
let final_key_receiver = hybrid_decapsulate(
    &receiver_x25519_sk,
    &receiver_mlkem_sk,
    &sender_pk,
    &ciphertext,
).expect("Failed to decapsulate");

assert_eq!(final_key_sender, final_key_receiver);
```

## Security & Auditing

This library was built with security as the foremost priority. All cryptographic primitives rely on standard, audited implementations (`dalek`, `RustCrypto`, `ml-kem`).

**Disclaimer:** While the underlying primitives are standard, the `zk-veil` orchestration layer itself has not yet undergone a formal, independent cryptographic audit. Use in production systems at your own risk.

## License

Licensed under either of

- [Apache License, Version 2.0](LICENSE-APACHE)
- [MIT License](LICENSE-MIT)

at your option.

### Contribution

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in this crate by you, as defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.
