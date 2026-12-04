package com.nekoppi.elibrary

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ElevatedButton
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.nekoppi.elibrary.data.ApiClient
import com.nekoppi.elibrary.data.AssistantRequest
import com.nekoppi.elibrary.data.AuthRequest
import com.nekoppi.elibrary.data.Book
import com.nekoppi.elibrary.data.DownloadRequest
import com.nekoppi.elibrary.data.LibraryApi
import com.nekoppi.elibrary.data.TokenStore
import com.nekoppi.elibrary.data.User
import kotlinx.coroutines.launch
import retrofit2.HttpException
import java.io.IOException

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val tokenStore = TokenStore(applicationContext)
        val api = ApiClient.create(tokenStore, BuildConfig.API_BASE_URL)
        setContent {
            MaterialTheme {
                LibraryApp(api = api, tokenStore = tokenStore)
            }
        }
    }
}

private enum class Section { Catalog, Assistant, Account }
private data class ChatLine(val text: String, val fromUser: Boolean, val books: List<Book> = emptyList())

@Composable
@OptIn(ExperimentalMaterial3Api::class)
private fun LibraryApp(api: LibraryApi, tokenStore: TokenStore) {
    val scope = rememberCoroutineScope()
    var section by rememberSaveable { mutableStateOf(Section.Catalog) }
    var books by remember { mutableStateOf(emptyList<Book>()) }
    var selectedBook by remember { mutableStateOf<Book?>(null) }
    var total by remember { mutableIntStateOf(0) }
    var offset by remember { mutableIntStateOf(0) }
    var query by rememberSaveable { mutableStateOf("") }
    var category by rememberSaveable { mutableStateOf("") }
    var user by remember { mutableStateOf<User?>(null) }
    var healthStatus by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    var showAuth by remember { mutableStateOf(false) }
    var downloadedCount by remember { mutableIntStateOf(0) }
    var remainingDownloads by remember { mutableStateOf<Int?>(null) }
    val chat = remember { mutableStateListOf<ChatLine>() }
    var pendingAssistantBookId by remember { mutableStateOf<Int?>(null) }

    suspend fun loadBooks(search: String = query, filter: String = category, start: Int = 0, append: Boolean = false) {
        isLoading = true
        error = null
        try {
            val response = api.books(
                query = search.trim().ifEmpty { null },
                category = filter.trim().ifEmpty { null },
                limit = 50,
                offset = start,
            )
            books = if (append) books + response.items else response.items
            total = response.total
            offset = start + response.items.size
        } catch (exception: Exception) {
            error = exception.readableMessage()
        } finally {
            isLoading = false
        }
    }

    LaunchedEffect(Unit) {
        try {
            healthStatus = api.health().status
        } catch (_: Exception) {
            healthStatus = null
        }
        loadBooks()
        if (tokenStore.get() != null) {
            try {
                user = api.me()
            } catch (exception: Exception) {
                if (exception is HttpException && exception.code() == 401) {
                    tokenStore.clear()
                } else {
                    error = exception.readableMessage()
                }
            }
        }
        try {
            remainingDownloads = api.downloadUsage(tokenStore.getOrCreateGuestId()).remaining
        } catch (exception: Exception) {
            error = exception.readableMessage()
        }
    }

    Scaffold(
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = section == Section.Catalog,
                    onClick = { selectedBook = null; section = Section.Catalog },
                    icon = { Icon(Icons.Default.AutoStories, contentDescription = "Catalog") },
                    label = { Text("Books") },
                )
                NavigationBarItem(
                    selected = section == Section.Assistant,
                    onClick = { selectedBook = null; section = Section.Assistant },
                    icon = { Icon(Icons.AutoMirrored.Filled.Chat, contentDescription = "Assistant") },
                    label = { Text("Assistant") },
                )
                NavigationBarItem(
                    selected = section == Section.Account,
                    onClick = { selectedBook = null; section = Section.Account },
                    icon = { Icon(Icons.Default.AccountCircle, contentDescription = "Account") },
                    label = { Text("Account") },
                )
            }
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            TopAppBar(
                title = { Text(if (selectedBook != null) "Book details" else "E-Library") },
                navigationIcon = {
                    if (selectedBook != null) {
                        TextButton(onClick = { selectedBook = null }) { Text("Back") }
                    }
                },
                actions = {
                    if (user == null) TextButton(onClick = { showAuth = true }) { Text("Sign in") }
                },
            )
            if (healthStatus != null) {
                Text(
                    "Service: $healthStatus",
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp),
                )
            }
            error?.let {
                Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 16.dp))
            }
            when {
                selectedBook != null -> BookDetail(
                    book = selectedBook!!,
                    isLoading = isLoading,
                    downloadCount = downloadedCount,
                    remaining = remainingDownloads,
                    canSave = user != null,
                    onSave = {
                        scope.launch {
                            try {
                                api.saveBook(selectedBook!!.id)
                                error = "Saved to My Library."
                            } catch (exception: Exception) {
                                error = exception.readableMessage()
                            }
                        }
                    },
                    onDownload = {
                        scope.launch {
                            isLoading = true
                            error = null
                            try {
                                val result = api.download(
                                    DownloadRequest(
                                        bookId = selectedBook!!.id,
                                        guestId = if (user == null) tokenStore.getOrCreateGuestId() else null,
                                    )
                                )
                                downloadedCount += 1
                                remainingDownloads = result.remaining
                            } catch (exception: Exception) {
                                error = exception.readableMessage()
                            } finally {
                                isLoading = false
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                section == Section.Catalog -> CatalogScreen(
                    books = books,
                    total = total,
                    query = query,
                    category = category,
                    loading = isLoading,
                    offset = offset,
                    onQueryChange = { query = it },
                    onCategoryChange = { category = it },
                    onSearch = { scope.launch { loadBooks(start = 0) } },
                    onLoadMore = { scope.launch { loadBooks(start = offset, append = true) } },
                    onSelect = { book ->
                        scope.launch {
                            isLoading = true
                            error = null
                            try {
                                selectedBook = api.book(book.id)
                            } catch (exception: Exception) {
                                error = exception.readableMessage()
                                selectedBook = book
                            } finally {
                                isLoading = false
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                section == Section.Assistant -> AssistantScreen(
                    chat = chat,
                    loading = isLoading,
                    onSelectBook = { selectedBook = it },
                    onSend = { message ->
                        scope.launch {
                            chat.add(ChatLine(message, true))
                            isLoading = true
                            error = null
                            try {
                                val response = api.assistant(
                                    AssistantRequest(message, pendingAssistantBookId)
                                )
                                chat.add(ChatLine(response.reply, false, response.books))
                                pendingAssistantBookId = response.confirmBookId
                            } catch (exception: Exception) {
                                error = exception.readableMessage()
                            } finally {
                                isLoading = false
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                else -> AccountScreen(
                    user = user,
                    downloadedCount = downloadedCount,
                    remainingDownloads = remainingDownloads,
                    onSignIn = { showAuth = true },
                    onLogout = {
                        tokenStore.clear()
                        user = null
                        error = null
                        scope.launch {
                            try {
                                remainingDownloads = api.downloadUsage(tokenStore.getOrCreateGuestId()).remaining
                            } catch (exception: Exception) {
                                error = exception.readableMessage()
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }

    if (showAuth) {
        AuthDialog(
            onDismiss = { showAuth = false },
            onSubmit = { username, email, password, register ->
                val response = if (register) {
                    api.register(AuthRequest(email = email, password = password, username = username))
                } else {
                    api.login(AuthRequest(email = email, password = password))
                }
                tokenStore.save(response.token)
                user = response.user
                remainingDownloads = api.downloadUsage(tokenStore.getOrCreateGuestId()).remaining
                error = null
                showAuth = false
            },
        )
    }
}

@Composable
private fun CatalogScreen(
    books: List<Book>,
    total: Int,
    query: String,
    category: String,
    loading: Boolean,
    offset: Int,
    onQueryChange: (String) -> Unit,
    onCategoryChange: (String) -> Unit,
    onSearch: () -> Unit,
    onLoadMore: () -> Unit,
    onSelect: (Book) -> Unit,
    modifier: Modifier = Modifier,
) {
    val categories = books.mapNotNull { it.category?.takeIf(String::isNotBlank) }.distinct()
    var categoryMenu by remember { mutableStateOf(false) }
    Column(modifier.padding(horizontal = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = query,
                onValueChange = onQueryChange,
                label = { Text("Search books") },
                singleLine = true,
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(8.dp))
            Button(onClick = onSearch) { Icon(Icons.Default.Search, contentDescription = "Search") }
        }
        Box {
            OutlinedButton(onClick = { categoryMenu = true }) {
                Text(category.ifBlank { "All categories" })
            }
            DropdownMenu(expanded = categoryMenu, onDismissRequest = { categoryMenu = false }) {
                DropdownMenuItem(
                    text = { Text("All categories") },
                    onClick = { onCategoryChange(""); categoryMenu = false },
                )
                categories.forEach { value ->
                    DropdownMenuItem(
                        text = { Text(value) },
                        onClick = { onCategoryChange(value); categoryMenu = false },
                    )
                }
            }
        }
        if (category.isNotBlank()) {
            TextButton(onClick = onSearch) { Text("Apply category filter") }
        }
        if (loading && books.isEmpty()) {
            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        } else if (books.isEmpty()) {
            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                Text("No books found. Try another search.")
            }
        } else {
            Text("$total books", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(vertical = 6.dp))
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(books, key = { it.id }) { book ->
                    BookCard(book = book, onClick = { onSelect(book) })
                }
                if (offset < total) {
                    item {
                        OutlinedButton(
                            onClick = onLoadMore,
                            enabled = !loading,
                            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                        ) { Text(if (loading) "Loading…" else "Load more") }
                    }
                }
            }
        }
    }
}

@Composable
private fun BookCard(book: Book, onClick: () -> Unit) {
    Card(Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            BookCover(book.coverUrl, Modifier.size(64.dp, 88.dp))
            Spacer(Modifier.width(12.dp))
            Column {
                Text(book.title, style = MaterialTheme.typography.titleMedium)
                book.author?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                book.category?.let { Text(it, style = MaterialTheme.typography.labelSmall) }
            }
        }
    }
}

@Composable
private fun BookCover(url: String?, modifier: Modifier = Modifier) {
    if (!url.isNullOrBlank()) {
        AsyncImage(
            model = url,
            contentDescription = "Book cover",
            contentScale = ContentScale.Crop,
            modifier = modifier,
        )
    } else {
        Card(modifier) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.AutoStories, contentDescription = null)
            }
        }
    }
}

@Composable
private fun BookDetail(
    book: Book,
    isLoading: Boolean,
    downloadCount: Int,
    remaining: Int?,
    canSave: Boolean,
    onSave: () -> Unit,
    onDownload: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier.padding(20.dp).verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        BookCover(book.coverUrl, Modifier.size(150.dp, 210.dp))
        Spacer(Modifier.height(16.dp))
        Text(book.title, style = MaterialTheme.typography.headlineSmall)
        book.author?.let { Text("By $it", style = MaterialTheme.typography.titleMedium) }
        book.category?.let { Text(it, style = MaterialTheme.typography.labelLarge) }
        Spacer(Modifier.height(12.dp))
        Text(book.description?.ifBlank { "No description available." } ?: "No description available.")
        Spacer(Modifier.height(20.dp))
        Button(onClick = onDownload, enabled = !isLoading) {
            Text(if (isLoading) "Working…" else "Download / borrow")
        }
        Text("Downloads this session: $downloadCount")
        remaining?.let { Text("Downloads remaining: $it") }
        if (canSave) {
            Spacer(Modifier.height(8.dp))
            OutlinedButton(onClick = onSave, enabled = !isLoading) { Text("Save to My Library") }
        }
    }
}

@Composable
private fun AssistantScreen(
    chat: List<ChatLine>,
    loading: Boolean,
    onSelectBook: (Book) -> Unit,
    onSend: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    var message by rememberSaveable { mutableStateOf("") }
    Column(modifier.padding(horizontal = 16.dp)) {
        if (chat.isEmpty()) {
            Text("Ask the library assistant to find a book or suggest your next read.")
        }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(chat) { line ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(if (line.fromUser) "You" else "Assistant", style = MaterialTheme.typography.labelLarge)
                        Text(line.text)
                        line.books.forEach { book ->
                            TextButton(onClick = { onSelectBook(book) }) {
                                Text("${book.title}${book.author?.let { " — $it" } ?: ""}")
                            }
                        }
                    }
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = message,
                onValueChange = { message = it },
                label = { Text("Message") },
                modifier = Modifier.weight(1f),
                enabled = !loading,
            )
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = { val sent = message.trim(); if (sent.isNotEmpty()) { message = ""; onSend(sent) } },
                enabled = message.isNotBlank() && !loading,
            ) { Text("Send") }
        }
    }
}

@Composable
private fun AccountScreen(
    user: User?,
    downloadedCount: Int,
    remainingDownloads: Int?,
    onSignIn: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (user == null) {
            Text("Browsing as a guest", style = MaterialTheme.typography.headlineSmall)
            Text("You can explore books, use the assistant, and download without signing in.")
            Button(onClick = onSignIn) { Text("Sign in or create account") }
        } else {
            Text("Welcome, ${user.username}", style = MaterialTheme.typography.headlineSmall)
            Text(user.email)
            user.role?.let { Text("Role: $it") }
            OutlinedButton(onClick = onLogout) { Text("Log out") }
        }
        Spacer(Modifier.height(12.dp))
        Text("Downloads this session: $downloadedCount")
        remainingDownloads?.let { Text("Downloads remaining: $it") }
    }
}

@Composable
private fun AuthDialog(onDismiss: () -> Unit, onSubmit: suspend (String, String, String, Boolean) -> Unit) {
    var register by rememberSaveable { mutableStateOf(false) }
    var username by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var submitting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (register) "Create account" else "Sign in") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (register) {
                    OutlinedTextField(username, { username = it }, label = { Text("Username") }, singleLine = true)
                }
                OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true)
                OutlinedTextField(
                    password,
                    { password = it },
                    label = { Text("Password") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                TextButton(onClick = { register = !register; error = null }) {
                    Text(if (register) "Already have an account? Sign in" else "New here? Create account")
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = !submitting && email.isNotBlank() && password.isNotBlank() && (!register || username.isNotBlank()),
                onClick = {
                    scope.launch {
                        submitting = true
                        error = null
                        try {
                            onSubmit(username.trim(), email.trim(), password, register)
                        } catch (exception: Exception) {
                            error = exception.readableMessage()
                        } finally {
                            submitting = false
                        }
                    }
                },
            ) { Text(if (submitting) "Please wait…" else if (register) "Register" else "Sign in") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

private fun Exception.readableMessage(): String = when (this) {
    is HttpException -> {
        val body = try {
            response()?.errorBody()?.string()?.take(300)
        } catch (_: IOException) {
            null
        }
        body?.takeIf { it.isNotBlank() } ?: "Request failed (${code()}). Please try again."
    }
    is IOException -> "Cannot reach the library server. Check your connection and API_BASE_URL."
    else -> message ?: "Something went wrong. Please try again."
}
