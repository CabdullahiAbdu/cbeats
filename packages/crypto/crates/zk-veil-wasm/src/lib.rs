use js_sys::Uint8Array;
use ml_kem::{
    MlKem768,
    kem::{Ciphertext, KeyInit},
};
use wasm_bindgen::prelude::*;
use x25519_dalek::{PublicKey as X25519PublicKey, StaticSecret};
use zk_veil::{
    aes::{SecureKey, decrypt_aes256_gcm, encrypt_aes256_gcm},
    bip39::generate_phrase,
    error::ZkCryptoError,
    kdf::derive_key,
    sharing::{hybrid_decapsulate, hybrid_encapsulate},
    streaming::{ChunkDecryptor, ChunkEncryptor},
};

// Helper: converts ZkCryptoError into a JsError for the WASM boundary
fn into_js_err(e: ZkCryptoError) -> JsError {
    JsError::new(&e.to_string())
}

#[wasm_bindgen]
pub fn wasm_generate_phrase() -> Result<Uint8Array, JsError> {
    let phrase = generate_phrase().map_err(into_js_err)?;
    Ok(Uint8Array::from(&phrase[..]))
}

#[wasm_bindgen]
pub fn wasm_derive_key(password: &Uint8Array, salt: &Uint8Array) -> Result<Uint8Array, JsError> {
    let pw_bytes = password.to_vec();
    let salt_bytes = salt.to_vec();
    let key = derive_key(&pw_bytes, &salt_bytes).map_err(into_js_err)?;
    Ok(Uint8Array::from(&key[..]))
}

#[wasm_bindgen]
pub fn wasm_encrypt_aes256_gcm(
    key: &Uint8Array,
    plaintext: &Uint8Array,
    aad: &Uint8Array,
) -> Result<js_sys::Object, JsError> {
    let key_bytes = key.to_vec();
    if key_bytes.len() != 32 {
        return Err(JsError::new("Key must be 32 bytes"));
    }

    let mut key_arr = [0u8; 32];
    key_arr.copy_from_slice(&key_bytes);
    let secure_key = SecureKey(key_arr);

    let (ciphertext, nonce) =
        encrypt_aes256_gcm(&secure_key, &plaintext.to_vec(), &aad.to_vec()).map_err(into_js_err)?;

    let result = js_sys::Object::new();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("ciphertext"),
        &Uint8Array::from(&ciphertext[..]),
    )
    .unwrap();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("nonce"),
        &Uint8Array::from(&nonce[..]),
    )
    .unwrap();

    Ok(result)
}

#[wasm_bindgen]
pub fn wasm_decrypt_aes256_gcm(
    key: &Uint8Array,
    ciphertext: &Uint8Array,
    nonce: &Uint8Array,
    aad: &Uint8Array,
) -> Result<Uint8Array, JsError> {
    let key_bytes = key.to_vec();
    if key_bytes.len() != 32 {
        return Err(JsError::new("Key must be 32 bytes"));
    }
    let mut key_arr = [0u8; 32];
    key_arr.copy_from_slice(&key_bytes);
    let secure_key = SecureKey(key_arr);

    let nonce_bytes = nonce.to_vec();
    if nonce_bytes.len() != 12 {
        return Err(JsError::new("Nonce must be 12 bytes"));
    }
    let mut nonce_arr = [0u8; 12];
    nonce_arr.copy_from_slice(&nonce_bytes);

    let plaintext =
        decrypt_aes256_gcm(&secure_key, &ciphertext.to_vec(), &nonce_arr, &aad.to_vec())
            .map_err(into_js_err)?;

    Ok(Uint8Array::from(&plaintext[..]))
}

// Streaming Wrapper
#[wasm_bindgen]
pub struct WasmChunkEncryptor {
    inner: ChunkEncryptor,
}

#[wasm_bindgen]
impl WasmChunkEncryptor {
    #[wasm_bindgen(constructor)]
    pub fn new(key: &Uint8Array, base_aad: &Uint8Array) -> Result<WasmChunkEncryptor, JsError> {
        let key_bytes = key.to_vec();
        if key_bytes.len() != 32 {
            return Err(JsError::new("Key must be 32 bytes"));
        }
        let mut key_arr = [0u8; 32];
        key_arr.copy_from_slice(&key_bytes);

        let inner =
            ChunkEncryptor::new(&SecureKey(key_arr), &base_aad.to_vec()).map_err(into_js_err)?;

        Ok(WasmChunkEncryptor { inner })
    }

    pub fn stream_nonce_prefix(&self) -> Uint8Array {
        Uint8Array::from(&self.inner.stream_nonce_prefix()[..])
    }

    pub fn encrypt_chunk(
        &mut self,
        data: &Uint8Array,
        is_last: bool,
    ) -> Result<Uint8Array, JsError> {
        let ciphertext = self
            .inner
            .encrypt_chunk(&data.to_vec(), is_last)
            .map_err(into_js_err)?;
        Ok(Uint8Array::from(&ciphertext[..]))
    }

    #[wasm_bindgen(getter)]
    pub fn is_finished(&self) -> bool {
        self.inner.is_finished()
    }
}

#[wasm_bindgen]
pub struct WasmChunkDecryptor {
    inner: ChunkDecryptor,
}

#[wasm_bindgen]
impl WasmChunkDecryptor {
    #[wasm_bindgen(constructor)]
    pub fn new(
        key: &Uint8Array,
        stream_nonce_prefix: &Uint8Array,
        base_aad: &Uint8Array,
    ) -> Result<WasmChunkDecryptor, JsError> {
        let key_bytes = key.to_vec();
        if key_bytes.len() != 32 {
            return Err(JsError::new("Key must be 32 bytes"));
        }
        let mut key_arr = [0u8; 32];
        key_arr.copy_from_slice(&key_bytes);

        let prefix_bytes = stream_nonce_prefix.to_vec();
        if prefix_bytes.len() != 8 {
            return Err(JsError::new("Nonce prefix must be 8 bytes"));
        }
        let mut prefix_arr = [0u8; 8];
        prefix_arr.copy_from_slice(&prefix_bytes);

        let inner = ChunkDecryptor::new(&SecureKey(key_arr), prefix_arr, &base_aad.to_vec())
            .map_err(into_js_err)?;

        Ok(WasmChunkDecryptor { inner })
    }

    pub fn decrypt_chunk(
        &mut self,
        ciphertext: &Uint8Array,
        is_last: bool,
    ) -> Result<Uint8Array, JsError> {
        let plaintext = self
            .inner
            .decrypt_chunk(&ciphertext.to_vec(), is_last)
            .map_err(into_js_err)?;
        Ok(Uint8Array::from(&plaintext[..]))
    }

    #[wasm_bindgen(getter)]
    pub fn is_finished(&self) -> bool {
        self.inner.is_finished()
    }
}

// ==========================================
// Hybrid PQC Key Sharing
// ==========================================

#[wasm_bindgen]
pub fn wasm_hybrid_encapsulate(
    receiver_x25519_pk: &Uint8Array,
    receiver_mlkem_pk: &Uint8Array,
) -> Result<js_sys::Object, JsError> {
    let r_x_bytes = receiver_x25519_pk.to_vec();
    if r_x_bytes.len() != 32 {
        return Err(JsError::new("X25519 pk must be 32 bytes"));
    }
    let mut x_arr = [0u8; 32];
    x_arr.copy_from_slice(&r_x_bytes);
    let x25519_pk = X25519PublicKey::from(x_arr);

    let r_m_bytes = receiver_mlkem_pk.to_vec();
    if r_m_bytes.len() != 1184 {
        return Err(JsError::new("ML-KEM pk must be 1184 bytes"));
    }
    let mlkem_pk = ml_kem::EncapsulationKey768::new(r_m_bytes.as_slice().try_into().unwrap())
        .map_err(|_| JsError::new("Invalid ML-KEM encapsulation key"))?;

    let (sender_pk, ciphertext, final_key) =
        hybrid_encapsulate(&x25519_pk, &mlkem_pk).map_err(into_js_err)?;

    let result = js_sys::Object::new();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("senderX25519Pk"),
        &Uint8Array::from(sender_pk.as_bytes().as_slice()),
    )
    .unwrap();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("mlkemCiphertext"),
        &Uint8Array::from(ciphertext.as_ref()),
    )
    .unwrap();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("finalKey"),
        &Uint8Array::from(&final_key[..]),
    )
    .unwrap();

    Ok(result)
}

#[wasm_bindgen]
pub fn wasm_hybrid_decapsulate(
    my_x25519_sk: &Uint8Array,
    my_mlkem_sk: &Uint8Array,
    sender_x25519_pk: &Uint8Array,
    mlkem_ciphertext: &Uint8Array,
) -> Result<Uint8Array, JsError> {
    let sk_x_bytes = my_x25519_sk.to_vec();
    if sk_x_bytes.len() != 32 {
        return Err(JsError::new("X25519 sk must be 32 bytes"));
    }
    let mut sk_arr = [0u8; 32];
    sk_arr.copy_from_slice(&sk_x_bytes);
    let x25519_sk = StaticSecret::from(sk_arr);

    let m_sk_bytes = my_mlkem_sk.to_vec();
    if m_sk_bytes.len() != 64 {
        return Err(JsError::new("ML-KEM sk seed must be 64 bytes"));
    }
    let mlkem_sk = ml_kem::DecapsulationKey768::new(
        &m_sk_bytes
            .as_slice()
            .try_into()
            .map_err(|_| JsError::new("Invalid ML-KEM decapsulation key"))?,
    );

    let pk_x_bytes = sender_x25519_pk.to_vec();
    if pk_x_bytes.len() != 32 {
        return Err(JsError::new("Sender X25519 pk must be 32 bytes"));
    }
    let mut pk_arr = [0u8; 32];
    pk_arr.copy_from_slice(&pk_x_bytes);
    let sender_pk = X25519PublicKey::from(pk_arr);

    let ct_bytes = mlkem_ciphertext.to_vec();
    if ct_bytes.len() != 1088 {
        return Err(JsError::new("ML-KEM ciphertext must be 1088 bytes"));
    }
    let ciphertext: Ciphertext<MlKem768> = ct_bytes
        .as_slice()
        .try_into()
        .map_err(|_| JsError::new("Invalid ML-KEM ciphertext"))?;

    let final_key =
        hybrid_decapsulate(&x25519_sk, &mlkem_sk, &sender_pk, &ciphertext).map_err(into_js_err)?;

    Ok(Uint8Array::from(&final_key[..]))
}

// ==========================================
// Initial Keypair Generation
// ==========================================
#[wasm_bindgen]
pub fn wasm_generate_keypairs(x25519_entropy: &Uint8Array) -> Result<js_sys::Object, JsError> {
    use ml_kem::{Kem, kem::KeyExport};

    let entropy_bytes = x25519_entropy.to_vec();
    if entropy_bytes.len() != 32 {
        return Err(JsError::new("Entropy must be 32 bytes"));
    }

    let mut x25519_bytes = [0u8; 32];
    x25519_bytes.copy_from_slice(&entropy_bytes);
    let x25519_sk = StaticSecret::from(x25519_bytes);
    let x25519_pk = X25519PublicKey::from(&x25519_sk);

    // Generate ML-KEM Keypair
    let (mlkem_sk, mlkem_pk) = MlKem768::generate_keypair();

    let result = js_sys::Object::new();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("x25519_sk"),
        &Uint8Array::from(&x25519_bytes[..]),
    )
    .unwrap();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("x25519_pk"),
        &Uint8Array::from(x25519_pk.as_bytes().as_slice()),
    )
    .unwrap();

    // ml_kem keys to bytes
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("mlkem_sk"),
        &Uint8Array::from(&mlkem_sk.to_bytes()[..]),
    )
    .unwrap();
    js_sys::Reflect::set(
        &result,
        &JsValue::from_str("mlkem_pk"),
        &Uint8Array::from(&mlkem_pk.to_bytes()[..]),
    )
    .unwrap();

    Ok(result)
}

#[wasm_bindgen]
pub struct ProcessedChunkWasm {
    ciphertext: Vec<u8>,
    plaintext_length: usize,
    locator: String,
    chunk_dek: Vec<u8>,
}

#[wasm_bindgen]
impl ProcessedChunkWasm {
    #[wasm_bindgen(getter)]
    pub fn ciphertext(&self) -> Uint8Array {
        Uint8Array::from(&self.ciphertext[..])
    }

    #[wasm_bindgen(getter)]
    pub fn plaintext_length(&self) -> usize {
        self.plaintext_length
    }

    #[wasm_bindgen(getter)]
    pub fn locator(&self) -> String {
        self.locator.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn chunk_dek(&self) -> Uint8Array {
        Uint8Array::from(&self.chunk_dek[..])
    }
}

#[wasm_bindgen]
pub fn wasm_process_file_chunks(
    file_bytes: &Uint8Array,
    master_key: &Uint8Array,
    profile_str: &str,
) -> Result<js_sys::Array, JsError> {
    let key_bytes = master_key.to_vec();
    if key_bytes.len() != 32 {
        return Err(JsError::new("Master key must be 32 bytes"));
    }
    let mut key_arr = [0u8; 32];
    key_arr.copy_from_slice(&key_bytes);

    let profile = match profile_str {
        "streaming" => zk_veil::chunking::ChunkingProfile::Streaming,
        "versioning" => zk_veil::chunking::ChunkingProfile::Versioning,
        _ => {
            return Err(JsError::new(
                "Invalid profile, use 'streaming' or 'versioning'",
            ));
        }
    };

    let bytes = file_bytes.to_vec();
    let chunks = zk_veil::chunking::chunk_and_encrypt_file(&bytes, &key_arr, profile)
        .map_err(|e| JsError::new(&e.to_string()))?;

    let result_array = js_sys::Array::new();
    for chunk in chunks {
        let wasm_chunk = ProcessedChunkWasm {
            ciphertext: chunk.ciphertext,
            plaintext_length: chunk.plaintext_length,
            locator: chunk.locator,
            chunk_dek: chunk.chunk_dek,
        };
        result_array.push(&JsValue::from(wasm_chunk));
    }

    Ok(result_array)
}
