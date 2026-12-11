package org.wikisubmission.android.backend

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The vault as the iOS app's Keychain holds the session: each value sealed with AES-GCM under a
 * key the Android Keystore keeps and never lets out, in the app's private files. A value that
 * cannot be opened, as after the key was lost, reads as none, which is signed out.
 */
class KeystoreVault(private val folder: File) : Vault {
  override fun read(name: String): String? =
    runCatching {
      val sealed = File(folder, "$name.sealed").takeIf { it.exists() }?.readBytes() ?: return null
      val cipher = Cipher.getInstance(CIPHER)
      cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(TAG_BITS, sealed, 0, IV_BYTES))
      String(cipher.doFinal(sealed, IV_BYTES, sealed.size - IV_BYTES), Charsets.UTF_8)
    }.getOrNull()

  override fun write(name: String, value: String?) {
    val file = File(folder, "$name.sealed")
    if (value == null) {
      file.delete()
      return
    }
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.ENCRYPT_MODE, key())
    val sealed = cipher.iv + cipher.doFinal(value.toByteArray(Charsets.UTF_8))
    folder.mkdirs()
    val beside = File(folder, "$name.sealed.new")
    beside.writeBytes(sealed)
    beside.renameTo(file)
  }

  private fun key(): SecretKey {
    val store = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    generator.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(KEY_BITS)
        .build(),
    )
    return generator.generateKey()
  }

  private companion object {
    const val KEYSTORE = "AndroidKeyStore"
    const val ALIAS = "org.wikisubmission.session"
    const val CIPHER = "AES/GCM/NoPadding"
    const val IV_BYTES = 12
    const val TAG_BITS = 128
    const val KEY_BITS = 256
  }
}
