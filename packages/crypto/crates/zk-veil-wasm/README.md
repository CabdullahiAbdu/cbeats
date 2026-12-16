# zk-veil-wasm

WASM Bindings for `zk-veil` (Zero-Knowledge E2EE with Post-Quantum Cryptography).

This package wraps the memory-safe `zk-veil` Rust cryptographic primitives and exposes them to JavaScript/TypeScript environments (like React, Node.js, and Vite) via WebAssembly.

## Why not just use WebCrypto API?

The native Browser `WebCrypto` API is powerful but lacks several critical features for a true Zero-Knowledge Web App:

1. **Memory Safety:** In JavaScript, strings are immutable and cannot be securely zeroized (wiped from memory). `WebCrypto` forces you to keep passwords and mnemonics in the garbage-collected JS heap, exposing them to memory dump attacks. `zk-veil-wasm` never exposes sensitive mnemonics or keys as strings; they are kept as `Uint8Array`s which can be manually zeroed out by the frontend (or auto-zeroed within WASM).
2. **Missing Primitives:** `WebCrypto` does not support Post-Quantum algorithms like ML-KEM (Kyber) or modern hashing algorithms like BLAKE3.
3. **Chunked AEAD:** `WebCrypto` requires you to load entire files into memory to encrypt them with AES-GCM, or roll your own chunking format which often leads to truncation or reordering vulnerabilities. `zk-veil` provides a mathematically sound `ChunkEncryptor` out-of-the-box.

## Features

- **TypeScript Definitions:** Fully typed for excellent developer experience.
- **Fast:** Compiled to highly optimized WebAssembly.
- **Memory Boundaries:** Sensitive operations execute within WASM's isolated memory space.

## Installation

```bash
# If using a local build:
npm install /path/to/zk-veil-wasm/pkg
```

## Usage Example

```typescript
import { 
    wasm_generate_phrase, 
    wasm_derive_key, 
    WasmChunkEncryptor 
} from 'zk-veil-wasm';

// 1. Generate an enterprise-grade 24-word recovery phrase (returned as bytes to prevent JS string leaks!)
const phraseBytes = wasm_generate_phrase();

// 2. Derive a master key from a password and salt using Argon2id
const passwordBytes = new TextEncoder().encode("super-secure-password");
const saltBytes = new Uint8Array(16); // random salt
const masterKey = wasm_derive_key(passwordBytes, saltBytes);

// 3. Stream encrypt a file
const encryptor = new WasmChunkEncryptor(masterKey, new TextEncoder().encode("file-id"));
const chunk1 = encryptor.encrypt_chunk(new Uint8Array([1, 2, 3]), false);
const chunk2 = encryptor.encrypt_chunk(new Uint8Array([4, 5, 6]), true);

// Verify truncation protection
console.log(encryptor.is_finished); // true

// Always zeroize sensitive bytes from JS memory after use!
phraseBytes.fill(0);
passwordBytes.fill(0);
masterKey.fill(0);
```

## Building

Ensure you have `wasm-pack` installed:
```bash
cargo install wasm-pack
wasm-pack build --target web
```

## License

Licensed under either of

- [Apache License, Version 2.0](LICENSE-APACHE)
- [MIT License](LICENSE-MIT)

at your option.

### Contribution

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in this crate by you, as defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.
