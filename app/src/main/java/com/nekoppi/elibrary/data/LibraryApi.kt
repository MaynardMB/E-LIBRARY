package com.nekoppi.elibrary.data

import android.content.Context
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import java.util.UUID

data class HealthResponse(val status: String)

data class Book(
    val id: String,
    val title: String,
    val author: String? = null,
    val category: String? = null,
    val description: String? = null,
    val coverUrl: String? = null,
)

data class BookListResponse(val items: List<Book> = emptyList(), val total: Int = 0)

data class User(
    val id: String,
    val username: String,
    val email: String,
    val role: String? = null,
)

data class AuthResponse(val token: String, val user: User)
data class AuthRequest(val email: String, val password: String, val username: String? = null)
data class DownloadRequest(val bookId: String, val guestId: String? = null)
data class DownloadResponse(val remaining: Int? = null, val used: Int? = null, val limit: Int? = null)
data class AssistantRequest(val message: String, val confirmBookId: Int? = null)
data class AssistantResponse(
    val reply: String,
    val books: List<Book> = emptyList(),
    val tools: List<String> = emptyList(),
    val confirmBookId: Int? = null,
    val savedBookId: Int? = null,
)
data class LibraryResponse(val items: List<Book> = emptyList(), val total: Int = 0)
data class SavedResponse(val saved: Boolean, val bookId: Int)

interface LibraryApi {
    @GET("health")
    suspend fun health(): HealthResponse

    @GET("books")
    suspend fun books(
        @Query("q") query: String? = null,
        @Query("category") category: String? = null,
        @Query("limit") limit: Int = 50,
        @Query("offset") offset: Int = 0,
    ): BookListResponse

    @GET("books/{id}")
    suspend fun book(@Path("id") id: String): Book

    @POST("auth/register")
    suspend fun register(@Body request: AuthRequest): AuthResponse

    @POST("auth/login")
    suspend fun login(@Body request: AuthRequest): AuthResponse

    @GET("auth/me")
    suspend fun me(): User

    @POST("downloads")
    suspend fun download(@Body request: DownloadRequest): DownloadResponse

    @GET("downloads")
    suspend fun downloadUsage(@Query("guestId") guestId: String): DownloadResponse

    @POST("assistant")
    suspend fun assistant(@Body request: AssistantRequest): AssistantResponse

    @GET("library")
    suspend fun library(): LibraryResponse

    @POST("library/{id}")
    suspend fun saveBook(@retrofit2.http.Path("id") id: String): SavedResponse

    @retrofit2.http.DELETE("library/{id}")
    suspend fun removeBook(@retrofit2.http.Path("id") id: String)
}

class TokenStore(context: Context) {
    private val preferences = context.getSharedPreferences("library_session", Context.MODE_PRIVATE)

    fun get(): String? = preferences.getString("auth_token", null)

    fun save(token: String) {
        preferences.edit().putString("auth_token", token).apply()
    }

    fun clear() {
        preferences.edit().remove("auth_token").apply()
    }

    fun getOrCreateGuestId(): String {
        val existing = preferences.getString("guest_id", null)
        if (existing != null) return existing
        val created = UUID.randomUUID().toString()
        preferences.edit().putString("guest_id", created).apply()
        return created
    }
}

object ApiClient {
    fun create(tokenStore: TokenStore, baseUrl: String): LibraryApi {
        val authInterceptor = Interceptor { chain ->
            val request = chain.request().newBuilder().apply {
                tokenStore.get()?.let { header("Authorization", "Bearer $it") }
            }.build()
            chain.proceed(request)
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .build()

        return Retrofit.Builder()
            .baseUrl(if (baseUrl.endsWith("/")) baseUrl else "$baseUrl/")
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(LibraryApi::class.java)
    }
}
