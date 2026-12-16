import init, { wasm_derive_key, wasm_generate_phrase, wasm_encrypt_aes256_gcm, wasm_decrypt_aes256_gcm, wasm_generate_keypairs, wasm_process_file_chunks } from 'zk-veil-wasm';
import wasmUrl from 'zk-veil-wasm/zk_veil_wasm_bg.wasm?url';

console.log('[CryptoWorker] Worker Script Loaded! wasmUrl:', wasmUrl);

let wasmInitialized = false;

self.onmessage = async (e: MessageEvent) => {
    const { type, payload, id } = e.data;
    console.log(`[CryptoWorker] Received message: ${type}, ID: ${id}`);

    try {
        if (!wasmInitialized) {
            console.log('[CryptoWorker] Initializing WASM...');
            await init(wasmUrl);
            console.log('[CryptoWorker] WASM initialized successfully.');
            wasmInitialized = true;
        }

        switch (type) {
            case 'DERIVE_KEYS': {
                const { password, salt } = payload;
                
                // Convert string to Uint8Array for Rust
                const encoder = new TextEncoder();
                const pwBytes = encoder.encode(password);
                
                // Salt is likely base64 from the server, we decode it
                const binaryString = atob(salt);
                const saltBytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    saltBytes[i] = binaryString.charCodeAt(i);
                }

                // Call the highly optimized Rust WASM function
                const derivedKey = wasm_derive_key(pwBytes, saltBytes);
                
                // Return to main thread
                self.postMessage({ 
                    id,
                    type: 'DERIVE_KEYS_SUCCESS', 
                    payload: { 
                        // First 32 bytes for Supabase Auth, next 32 bytes for Local AES-GCM Crypto
                        // In reality HKDF handles the split securely inside Rust if designed so,
                        // but here we just return the bytes to the UI
                        derivedKey: Array.from(derivedKey) 
                    } 
                });
                break;
            }
            case 'GENERATE_INITIAL_KEYS': {
                console.log('[CryptoWorker] Starting GENERATE_INITIAL_KEYS...');
                const { password, salt, entropy } = payload;
                
                // 1. Derive Keys (like DERIVE_KEYS)
                console.log('[CryptoWorker] Deriving keys...');
                const encoder = new TextEncoder();
                const pwBytes = encoder.encode(password);
                
                const binaryString = atob(salt);
                const saltBytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    saltBytes[i] = binaryString.charCodeAt(i);
                }
                const derivedKey = wasm_derive_key(pwBytes, saltBytes);
                console.log('[CryptoWorker] Keys derived successfully');
                
                // We split the 64-byte derivedKey:
                // First 32 bytes for Supabase Auth (auth_hash)
                // Next 32 bytes for Vault Crypto (crypto_key)
                const authHash = derivedKey.slice(0, 32);
                const cryptoKey = derivedKey.slice(32, 64);
                
                // 2. Generate Master Key (pure random 32 bytes)
                const masterKey = new Uint8Array(32);
                crypto.getRandomValues(masterKey);
                
                const emptyAad = new Uint8Array(0);
                console.log('[CryptoWorker] Encrypting master key (Wrap 1)...');
                const encryptedMasterKeyObj: any = wasm_encrypt_aes256_gcm(cryptoKey, masterKey, emptyAad);
                console.log('[CryptoWorker] Master key encrypted successfully (Wrap 1)');
                
                // 4. Generate Mnemonic & Encrypt Master Key (Wrap 2)
                console.log('[CryptoWorker] Generating Mnemonic for Wrap 2...');
                const mnemonicBytesFromWasm = wasm_generate_phrase();
                const mnemonic = new TextDecoder().decode(mnemonicBytesFromWasm);
                
                // We derive a KEK from the mnemonic
                // Using wasm_derive_key but with a static salt for the mnemonic to act as KDF
                // The architecture says "HKDF from BIP39 seed", but since our WASM currently only exposes derive_key (Argon2id),
                // we'll use Argon2id on the mnemonic string to derive the KEK. This is actually stronger than HKDF.
                const mnemonicSalt = new TextEncoder().encode("cbeats_recovery_salt_v1"); // Static domain separator salt
                // wasm_derive_key returns 64 bytes, but AES-256-GCM expects exactly 32 bytes for the key.
                const mnemonicKEK = wasm_derive_key(mnemonicBytesFromWasm, mnemonicSalt).slice(0, 32);
                
                console.log('[CryptoWorker] Encrypting master key (Wrap 2)...');
                const encryptedMnemonicObj: any = wasm_encrypt_aes256_gcm(mnemonicKEK, masterKey, emptyAad);
                
                // 4. Generate X25519 and ML-KEM Keypairs
                const entropyArr = new Uint8Array(entropy);
                console.log('[CryptoWorker] Generating X25519 and ML-KEM Keypairs...');
                const keypairs: any = wasm_generate_keypairs(entropyArr);
                console.log('[CryptoWorker] Keypairs generated successfully');
                
                console.log('[CryptoWorker] Posting success message...');
                
                self.postMessage({
                    id,
                    type: 'GENERATE_INITIAL_KEYS_SUCCESS',
                    payload: {
                        masterKey: Array.from(masterKey),
                        authHash: btoa(String.fromCharCode(...authHash)),
                        encryptedMasterKey: {
                            ciphertext: btoa(String.fromCharCode(...encryptedMasterKeyObj.ciphertext)),
                            nonce: btoa(String.fromCharCode(...encryptedMasterKeyObj.nonce))
                        },
                        encryptedMnemonic: {
                            ciphertext: btoa(String.fromCharCode(...encryptedMnemonicObj.ciphertext)),
                            nonce: btoa(String.fromCharCode(...encryptedMnemonicObj.nonce))
                        },
                        mnemonic,
                        publicKeys: {
                            x25519: btoa(String.fromCharCode(...keypairs.x25519_pk)),
                            mlkem: btoa(String.fromCharCode(...keypairs.mlkem_pk))
                        }
                    }
                });
                break;
            }
            case 'UNWRAP_MASTER_KEY': {
                console.log('[CryptoWorker] Starting UNWRAP_MASTER_KEY...');
                const { cryptoKey, encryptedObjStr } = payload;
                
                // Parse the base64 encrypted object (nonce:ciphertext)
                const [nonceB64, ciphertextB64] = encryptedObjStr.split(':');
                if (!nonceB64 || !ciphertextB64) {
                    throw new Error("Invalid encrypted format. Expected nonce:ciphertext");
                }
                
                const nonceBinary = atob(nonceB64);
                const nonceBytes = new Uint8Array(nonceBinary.length);
                for (let i = 0; i < nonceBinary.length; i++) {
                    nonceBytes[i] = nonceBinary.charCodeAt(i);
                }
                
                const ciphertextBinary = atob(ciphertextB64);
                const ciphertextBytes = new Uint8Array(ciphertextBinary.length);
                for (let i = 0; i < ciphertextBinary.length; i++) {
                    ciphertextBytes[i] = ciphertextBinary.charCodeAt(i);
                }
                
                const cryptoKeyBytes = new Uint8Array(cryptoKey);
                const emptyAad = new Uint8Array(0);
                
                console.log('[CryptoWorker] Decrypting Master Key...');
                const decryptedMasterKey = wasm_decrypt_aes256_gcm(cryptoKeyBytes, ciphertextBytes, nonceBytes, emptyAad);
                console.log('[CryptoWorker] Master Key decrypted successfully!');
                
                self.postMessage({
                    id,
                    type: 'UNWRAP_MASTER_KEY_SUCCESS',
                    payload: {
                        masterKey: Array.from(decryptedMasterKey)
                    }
                });
                break;
            }
            case 'UNWRAP_MASTER_KEY_MNEMONIC': {
                console.log('[CryptoWorker] Starting UNWRAP_MASTER_KEY_MNEMONIC...');
                const { mnemonic, email, encryptedObjStr } = payload;
                
                // Parse the base64 encrypted object (nonce:ciphertext)
                const [nonceB64, ciphertextB64] = encryptedObjStr.split(':');
                if (!nonceB64 || !ciphertextB64) {
                    throw new Error("Invalid encrypted format. Expected nonce:ciphertext");
                }
                
                const nonceBinary = atob(nonceB64);
                const nonceBytes = new Uint8Array(nonceBinary.length);
                for (let i = 0; i < nonceBinary.length; i++) {
                    nonceBytes[i] = nonceBinary.charCodeAt(i);
                }
                
                const ciphertextBinary = atob(ciphertextB64);
                const ciphertextBytes = new Uint8Array(ciphertextBinary.length);
                for (let i = 0; i < ciphertextBinary.length; i++) {
                    ciphertextBytes[i] = ciphertextBinary.charCodeAt(i);
                }
                
                // Derive Mnemonic KEK
                const mnemonicSalt = new TextEncoder().encode("cbeats_recovery_salt_v1");
                const mnemonicBytes = new TextEncoder().encode(mnemonic);
                const mnemonicKEK = wasm_derive_key(mnemonicBytes, mnemonicSalt).slice(0, 32);
                
                const emptyAad = new Uint8Array(0);
                
                console.log('[CryptoWorker] Decrypting Master Key from Mnemonic Wrap 2...');
                const decryptedMasterKey = wasm_decrypt_aes256_gcm(mnemonicKEK, ciphertextBytes, nonceBytes, emptyAad);
                console.log('[CryptoWorker] Master Key decrypted successfully from Mnemonic!');
                
                self.postMessage({
                    id,
                    type: 'UNWRAP_MASTER_KEY_SUCCESS',
                    payload: {
                        masterKey: Array.from(decryptedMasterKey)
                    }
                });
                break;
            }
            case 'REWRAP_MASTER_KEY': {
                console.log('[CryptoWorker] Starting REWRAP_MASTER_KEY...');
                const { password, salt, masterKey } = payload;

                // 1. Derive Keys (like DERIVE_KEYS)
                const encoder = new TextEncoder();
                const pwBytes = encoder.encode(password);
                
                const binaryString = atob(salt);
                const saltBytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    saltBytes[i] = binaryString.charCodeAt(i);
                }
                const derivedKey = wasm_derive_key(pwBytes, saltBytes);
                
                const authHash = derivedKey.slice(0, 32);
                const cryptoKey = derivedKey.slice(32, 64);

                // 2. Encrypt Master Key with new cryptoKey (Wrap 1)
                const emptyAad = new Uint8Array(0);
                const masterKeyBytes = new Uint8Array(masterKey);
                const encryptedMasterKeyObj: any = wasm_encrypt_aes256_gcm(cryptoKey, masterKeyBytes, emptyAad);
                
                self.postMessage({
                    id,
                    type: 'REWRAP_MASTER_KEY_SUCCESS',
                    payload: {
                        authHash: btoa(String.fromCharCode(...authHash)),
                        cryptoKey: Array.from(cryptoKey),
                        encryptedMasterKeyStr: btoa(String.fromCharCode(...encryptedMasterKeyObj.nonce)) + ":" + btoa(String.fromCharCode(...encryptedMasterKeyObj.ciphertext))
                    }
                });
                break;
            }
            case 'PROCESS_FILE_CHUNKS': {
                const { masterKey, fileBuffer, profile } = payload;
                const masterKeyBytes = new Uint8Array(masterKey);
                const fileBytes = new Uint8Array(fileBuffer);
                
                const chunksArray = wasm_process_file_chunks(fileBytes, masterKeyBytes, profile);
                
                const resultChunks = [];
                for (let i = 0; i < chunksArray.length; i++) {
                    const chunk = chunksArray[i];
                    resultChunks.push({
                        ciphertext: chunk.ciphertext, // Uint8Array
                        plaintextLength: chunk.plaintext_length,
                        locator: chunk.locator,
                        chunkDek: Array.from(chunk.chunk_dek)
                    });
                }
                
                self.postMessage({
                    id,
                    type: 'PROCESS_FILE_CHUNKS_SUCCESS',
                    payload: { chunks: resultChunks }
                });
                break;
            }
            case 'WRAP_FILE_METADATA': {
                const { masterKey, manifestJson, displayName } = payload;
                const masterKeyBytes = new Uint8Array(masterKey);
                const emptyAad = new Uint8Array(0);
                
                // DEK is no longer wrapped here because chunks derive their own DEKs via HKDF.
                const encryptedDekBase64 = "";

                // 2. Wrap Manifest
                const manifestBytes = new TextEncoder().encode(manifestJson);
                const encryptedManifestObj: any = wasm_encrypt_aes256_gcm(masterKeyBytes, manifestBytes, emptyAad);
                const encryptedManifestBase64 = btoa(String.fromCharCode(...encryptedManifestObj.nonce)) + ":" + btoa(String.fromCharCode(...encryptedManifestObj.ciphertext));

                // 3. Wrap Display Name
                const displayNameBytes = new TextEncoder().encode(displayName);
                const encryptedDisplayNameObj: any = wasm_encrypt_aes256_gcm(masterKeyBytes, displayNameBytes, emptyAad);
                const encryptedDisplayNameBase64 = btoa(String.fromCharCode(...encryptedDisplayNameObj.nonce)) + ":" + btoa(String.fromCharCode(...encryptedDisplayNameObj.ciphertext));

                self.postMessage({
                    id,
                    type: 'WRAP_FILE_METADATA_SUCCESS',
                    payload: {
                        encryptedDek: encryptedDekBase64,
                        encryptedManifest: encryptedManifestBase64,
                        encryptedDisplayName: encryptedDisplayNameBase64
                    }
                });
                break;
            }
            case 'GENERATE_TREE_MAC': {
                const { masterKey, macPayloadString } = payload;
                const cryptoKey = await crypto.subtle.importKey(
                    "raw",
                    new Uint8Array(masterKey),
                    { name: "HMAC", hash: "SHA-256" },
                    false,
                    ["sign"]
                );
                const macBuffer = await crypto.subtle.sign(
                    "HMAC",
                    cryptoKey,
                    new TextEncoder().encode(macPayloadString)
                );
                const macBase64 = btoa(String.fromCharCode(...new Uint8Array(macBuffer)));
                
                self.postMessage({
                    id,
                    type: 'GENERATE_TREE_MAC_SUCCESS',
                    payload: { treeMac: macBase64 }
                });
                break;
            }
            case 'DECRYPT_METADATA': {
                const { masterKey, encryptedDisplayName, encryptedManifest, encryptedDek } = payload;
                const masterKeyBytes = new Uint8Array(masterKey);
                const emptyAad = new Uint8Array(0);

                let decryptedDisplayName = "";
                let decryptedManifest = null;
                let decryptedDek: Uint8Array | null = null;

                // Helper to decode Base64 and split nonce:ciphertext
                const decryptB64Raw = (b64: string) => {
                    if (!b64) throw new Error("Empty encrypted string");
                    const parts = b64.split(":");
                    if (parts.length !== 2) {
                        console.error("Invalid encrypted format, returning empty byte array. Received:", b64);
                        throw new Error(`Invalid encrypted format. Contains ${parts.length} parts.`);
                    }
                    const nonce = new Uint8Array(atob(parts[0]).split('').map(c => c.charCodeAt(0)));
                    const ciphertext = new Uint8Array(atob(parts[1]).split('').map(c => c.charCodeAt(0)));
                    return wasm_decrypt_aes256_gcm(masterKeyBytes, ciphertext, nonce, emptyAad);
                };

                const decryptB64Text = (b64: string) => {
                    try {
                        const dec = decryptB64Raw(b64);
                        return new TextDecoder().decode(dec);
                    } catch (e) {
                        return "Unknown (Decryption Error)";
                    }
                };

                decryptedDisplayName = decryptB64Text(encryptedDisplayName);

                if (encryptedManifest && encryptedManifest !== "null" && encryptedManifest !== "") {
                    try {
                        decryptedManifest = JSON.parse(decryptB64Text(encryptedManifest));
                    } catch (e) {
                        decryptedManifest = {};
                    }
                }

                if (encryptedDek && encryptedDek !== "null" && encryptedDek !== "") {
                    try {
                        decryptedDek = decryptB64Raw(encryptedDek);
                    } catch (e) {
                        decryptedDek = null;
                    }
                }

                self.postMessage({
                    id,
                    type: 'DECRYPT_METADATA_SUCCESS',
                    payload: {
                        displayName: decryptedDisplayName,
                        manifest: decryptedManifest,
                        dek: decryptedDek
                    }
                });
                break;
            }
            default:
                throw new Error(`Unknown message type: ${type}`);
        }
    } catch (error: any) {
        self.postMessage({ id, type: 'ERROR', error: error.message });
    }
};
