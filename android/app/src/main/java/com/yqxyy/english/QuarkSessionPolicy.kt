package com.yqxyy.english

/** Local-only rules for reuse of a verified first-party session's directory metadata. */
internal object QuarkSessionPolicy {
    private const val TTL_MS=5*60*1000L
    private val idPattern=Regex("[A-Za-z0-9_-]{1,160}")
    fun validId(value:String?):Boolean=value!=null&&idPattern.matches(value)
    fun cacheFresh(indexedFolder:String?,requestedFolder:String,indexedAt:Long,now:Long):Boolean =
        indexedFolder==requestedFolder&&indexedAt>0&&now>=indexedAt&&now-indexedAt<TTL_MS
    fun fingerprint(salt:String,cookieHeader:String):String? {
        val normalized=cookieHeader.split(';').map{it.trim()}.filter{it.isNotEmpty()}.sorted()
        if(normalized.isEmpty())return null
        // This non-reversible, locally salted marker is never accepted as authentication.
        val bytes=java.security.MessageDigest.getInstance("SHA-256")
            .digest((salt+"\u0000"+normalized.joinToString(";")).toByteArray(Charsets.UTF_8))
        return bytes.joinToString(""){"%02x".format(it.toInt() and 0xff)}
    }
}
