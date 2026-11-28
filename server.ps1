param(
    [int]$Port = 8090
)

$ErrorActionPreference = "Stop"
$PublicDir = Join-Path $PSScriptRoot "public"
$DataDir = Join-Path $PSScriptRoot "data"
if (-not (Test-Path $DataDir)) {
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}
$LeaderboardFile = Join-Path $DataDir "leaderboard.json"

$csharpSource = @"
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

public class FairyChessServer
{
    private TcpListener _listener;
    private volatile bool _running;
    private readonly string _rootDir;
    private readonly string _leaderboardPath;
    private readonly string _accountsPath;
    private readonly int _port;
    private int _nextId = 1;
    private int _nextMatchId = 1;
    private readonly Random _rng = new Random();

    private readonly ConcurrentDictionary<string, ClientSession> _clients = new ConcurrentDictionary<string, ClientSession>();
    private readonly ConcurrentDictionary<string, RoomInfo> _rooms = new ConcurrentDictionary<string, RoomInfo>(StringComparer.OrdinalIgnoreCase);
    private readonly List<QueueEntry> _matchQueue = new List<QueueEntry>();
    private readonly List<LeaderboardEntry> _leaderboard = new List<LeaderboardEntry>();
    private readonly Dictionary<string, AccountRecord> _accountsById = new Dictionary<string, AccountRecord>();
    private readonly Dictionary<string, AccountRecord> _accountsByLower = new Dictionary<string, AccountRecord>();
    private readonly Dictionary<string, SessionRecord> _sessions = new Dictionary<string, SessionRecord>();
    private readonly object _stateLock = new object();

    public class AccountRecord
    {
        public string Id;
        public string Username;
        public string UsernameLower;
        public string PasswordHash;
        public string GameStateJson;
    }

    public class SessionRecord
    {
        public string Token;
        public string UserId;
        public DateTime ExpiresAt;
    }

    public class ClientSession
    {
        public string Id;
        public string PlayerId = "";
        public string Name = "user00000000";
        public string Avatar = "knight";
        public int Rating = 1200;
        public string DeckJson = "{}";
        public string RoomCode = null;
        public NetworkStream Stream;
        public TcpClient Tcp;
        public readonly object WriteLock = new object();
        public volatile bool Connected = true;
    }

    public class QueueEntry
    {
        public string ClientId;
        public string TimeControl;
        public int TimeMs;
        public int IncrementMs;
        public int BudgetCap;
        public string DeckJson;
        public DateTime EnqueuedAt;
    }

    public class RoomInfo
    {
        public string Code;
        public string MatchId;
        public string HostId;
        public string WhiteClientId;
        public string BlackClientId;
        public string WhiteDeckJson;
        public string BlackDeckJson;
        public string TimeControl = "5+0";
        public int TimeMs = 300000;
        public int IncrementMs = 0;
        public int BudgetCap = 39;
        public bool IsPublic = true;
        public bool IsRated = true;
        public bool Started = false;
        public bool Finished = false;
        public string RematchVotes = "";
        public DateTime CreatedAt = DateTime.UtcNow;
    }

    public class LeaderboardEntry
    {
        public string id;
        public string name;
        public int rating;
        public int wins;
        public int losses;
        public int draws;
        public bool isBot;
        public string tier;
    }

    public FairyChessServer(string rootDir, string leaderboardPath, int port)
    {
        _rootDir = Path.GetFullPath(rootDir);
        _leaderboardPath = leaderboardPath;
        _accountsPath = Path.Combine(Path.GetDirectoryName(leaderboardPath), "accounts.json");
        _port = port;
        LoadLeaderboard();
        LoadAccounts();
    }

    public void Start()
    {
        _listener = new TcpListener(IPAddress.Any, _port);
        _listener.Start();
        _running = true;
        Task.Run(() => AcceptLoop());
    }

    public void Stop()
    {
        _running = false;
        try { _listener.Stop(); } catch { }
        foreach (var kv in _clients)
        {
            try { kv.Value.Tcp.Close(); } catch { }
        }
    }

    private void LoadLeaderboard()
    {
        lock (_stateLock)
        {
            _leaderboard.Clear();
            try
            {
                if (File.Exists(_leaderboardPath))
                {
                    string txt = File.ReadAllText(_leaderboardPath, Encoding.UTF8);
                    MatchCollection mc = Regex.Matches(txt, "\\{[^\\{\\}]+\\}");
                    foreach (Match m in mc)
                    {
                        string obj = m.Value;
                        string id = ExtractJsonString(obj, "id");
                        string name = ExtractJsonString(obj, "name");
                        if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(name)) continue;
                        LeaderboardEntry e = new LeaderboardEntry();
                        e.id = id;
                        e.name = name;
                        e.rating = ExtractJsonInt(obj, "rating", 1200);
                        e.wins = ExtractJsonInt(obj, "wins", 0);
                        e.losses = ExtractJsonInt(obj, "losses", 0);
                        e.draws = ExtractJsonInt(obj, "draws", 0);
                        e.isBot = ExtractJsonBool(obj, "isBot", false);
                        e.tier = ComputeTier(e.rating);
                        _leaderboard.Add(e);
                    }
                }
            }
            catch { }

            if (_leaderboard.Count == 0)
            {
                AddSeedBot("bot_omega", "매그너스 [AI]", 2400, 148, 6, 12);
                AddSeedBot("bot_athena", "빅터 [AI]", 2000, 112, 18, 15);
                AddSeedBot("bot_kaspa", "소피아 [AI]", 1600, 84, 31, 9);
                AddSeedBot("bot_hans", "다니엘 [AI]", 1200, 52, 44, 11);
                AddSeedBot("bot_elena", "엘레나 [AI]", 800, 29, 55, 6);
                AddSeedBot("bot_martin", "마틴 [AI]", 400, 11, 78, 4);
                SaveLeaderboardUnlocked();
            }
        }
    }

    private void AddSeedBot(string id, string name, int rating, int wins, int losses, int draws)
    {
        LeaderboardEntry e = new LeaderboardEntry();
        e.id = id;
        e.name = name;
        e.rating = rating;
        e.wins = wins;
        e.losses = losses;
        e.draws = draws;
        e.isBot = true;
        e.tier = ComputeTier(rating);
        _leaderboard.Add(e);
    }

    private static string ComputeTier(int rating)
    {
        if (rating >= 2300) return "페어리 챌린저";
        if (rating >= 2000) return "그랜드마스터";
        if (rating >= 1800) return "마스터";
        if (rating >= 1600) return "다이아몬드";
        if (rating >= 1400) return "플래티넘";
        if (rating >= 1200) return "골드";
        if (rating >= 1000) return "실버";
        return "브론즈";
    }

    private void UpsertLeaderboard(string playerId, string name, int rating, int wins, int losses, int draws)
    {
        if (string.IsNullOrEmpty(playerId)) return;
        lock (_stateLock)
        {
            LeaderboardEntry existing = null;
            for (int i = 0; i < _leaderboard.Count; i++)
            {
                if (_leaderboard[i].id == playerId)
                {
                    existing = _leaderboard[i];
                    break;
                }
            }
            if (existing == null)
            {
                existing = new LeaderboardEntry();
                existing.id = playerId;
                existing.isBot = false;
                _leaderboard.Add(existing);
            }
            existing.name = string.IsNullOrEmpty(name) ? "기사" : name;
            existing.rating = rating;
            existing.wins = wins;
            existing.losses = losses;
            existing.draws = draws;
            existing.tier = ComputeTier(rating);
            SaveLeaderboardUnlocked();
        }
    }

    private void SaveLeaderboardUnlocked()
    {
        try
        {
            string json = BuildLeaderboardJsonUnlocked();
            File.WriteAllText(_leaderboardPath, json, Encoding.UTF8);
        }
        catch { }
    }

    private string BuildLeaderboardJsonUnlocked()
    {
        List<LeaderboardEntry> sorted = _leaderboard.OrderByDescending(x => x.rating).Take(50).ToList();
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < sorted.Count; i++)
        {
            LeaderboardEntry e = sorted[i];
            if (i > 0) sb.Append(",");
            sb.Append("{\"id\":\"").Append(EscapeJson(e.id))
              .Append("\",\"name\":\"").Append(EscapeJson(e.name))
              .Append("\",\"rating\":").Append(e.rating)
              .Append(",\"wins\":").Append(e.wins)
              .Append(",\"losses\":").Append(e.losses)
              .Append(",\"draws\":").Append(e.draws)
              .Append(",\"isBot\":").Append(e.isBot ? "true" : "false")
              .Append(",\"tier\":\"").Append(EscapeJson(ComputeTier(e.rating)))
              .Append("\"}");
        }
        sb.Append("]");
        return sb.ToString();
    }

    private async Task AcceptLoop()
    {
        while (_running)
        {
            try
            {
                TcpClient tcp = await _listener.AcceptTcpClientAsync().ConfigureAwait(false);
                tcp.NoDelay = true;
                var _ = Task.Run(() => HandleConnection(tcp));
            }
            catch
            {
                if (!_running) break;
            }
        }
    }

    private void HandleConnection(TcpClient tcp)
    {
        try
        {
            NetworkStream stream = tcp.GetStream();
            stream.ReadTimeout = 30000;

            string headerText = ReadHttpHeader(stream);
            if (string.IsNullOrEmpty(headerText))
            {
                tcp.Close();
                return;
            }

            string[] lines = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None);
            string[] reqParts = lines[0].Split(' ');
            if (reqParts.Length < 2)
            {
                tcp.Close();
                return;
            }

            string method = reqParts[0].ToUpperInvariant();
            string rawUrl = reqParts[1];
            string pathOnly = rawUrl.Split('?')[0];

            Dictionary<string, string> headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 1; i < lines.Length; i++)
            {
                int idx = lines[i].IndexOf(':');
                if (idx > 0)
                {
                    headers[lines[i].Substring(0, idx).Trim()] = lines[i].Substring(idx + 1).Trim();
                }
            }

            if (method == "OPTIONS")
            {
                WriteHttpResponse(stream, "204 No Content", "text/plain; charset=utf-8", new byte[0]);
                tcp.Close();
                return;
            }

            if (headers.ContainsKey("Upgrade") &&
                headers["Upgrade"].IndexOf("websocket", StringComparison.OrdinalIgnoreCase) >= 0 &&
                headers.ContainsKey("Sec-WebSocket-Key"))
            {
                stream.ReadTimeout = Timeout.Infinite;
                HandleWebSocket(tcp, stream, headers["Sec-WebSocket-Key"]);
                return;
            }

            if (pathOnly.Equals("/api/info", StringComparison.OrdinalIgnoreCase))
            {
                ServeServerInfo(stream);
                tcp.Close();
                return;
            }

            if (pathOnly.Equals("/api/leaderboard", StringComparison.OrdinalIgnoreCase))
            {
                if (method == "POST")
                {
                    string bodyStr = ReadPostBody(stream, headers);
                    if (!string.IsNullOrEmpty(bodyStr))
                    {
                        string pid = ExtractJsonString(bodyStr, "id");
                        string pname = ExtractJsonString(bodyStr, "name");
                        int prating = ExtractJsonInt(bodyStr, "rating", 1200);
                        int pwins = ExtractJsonInt(bodyStr, "wins", 0);
                        int plosses = ExtractJsonInt(bodyStr, "losses", 0);
                        int pdraws = ExtractJsonInt(bodyStr, "draws", 0);
                        UpsertLeaderboard(pid, pname, prating, pwins, plosses, pdraws);
                    }
                }
                string lbJson;
                lock (_stateLock) { lbJson = BuildLeaderboardJsonUnlocked(); }
                WriteHttpResponse(stream, "200 OK", "application/json; charset=utf-8", Encoding.UTF8.GetBytes(lbJson));
                tcp.Close();
                return;
            }

            if (pathOnly.Equals("/api/auth/signup", StringComparison.OrdinalIgnoreCase) && method == "POST")
            {
                HandleAuthSignup(stream, ReadPostBody(stream, headers));
                tcp.Close();
                return;
            }

            if (pathOnly.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase) && method == "POST")
            {
                HandleAuthLogin(stream, ReadPostBody(stream, headers));
                tcp.Close();
                return;
            }

            if (pathOnly.Equals("/api/auth/logout", StringComparison.OrdinalIgnoreCase) && method == "POST")
            {
                HandleAuthLogout(stream, ExtractBearerToken(headers));
                tcp.Close();
                return;
            }

            if (pathOnly.Equals("/api/cloud/me", StringComparison.OrdinalIgnoreCase) && method == "GET")
            {
                HandleCloudMe(stream, ExtractBearerToken(headers));
                tcp.Close();
                return;
            }

            if (pathOnly.Equals("/api/cloud/save", StringComparison.OrdinalIgnoreCase) && method == "POST")
            {
                HandleCloudSave(stream, ExtractBearerToken(headers), ReadPostBody(stream, headers));
                tcp.Close();
                return;
            }

            ServeStaticFile(stream, method, pathOnly);
            tcp.Close();
        }
        catch
        {
            try { tcp.Close(); } catch { }
        }
    }

    private string ReadPostBody(NetworkStream stream, Dictionary<string, string> headers)
    {
        int contentLen = 0;
        if (headers.ContainsKey("Content-Length")) int.TryParse(headers["Content-Length"], out contentLen);
        if (contentLen <= 0 || contentLen > 524288) return "";
        byte[] bodyBuf = new byte[contentLen];
        if (!ReadExact(stream, bodyBuf, 0, contentLen)) return "";
        return Encoding.UTF8.GetString(bodyBuf);
    }

    private static string ExtractBearerToken(Dictionary<string, string> headers)
    {
        if (!headers.ContainsKey("Authorization")) return "";
        string val = headers["Authorization"].Trim();
        if (val.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return val.Substring(7).Trim();
        }
        return "";
    }

    private static string RandomHex(int byteLen)
    {
        byte[] b = new byte[byteLen];
        using (RNGCryptoServiceProvider rng = new RNGCryptoServiceProvider())
        {
            rng.GetBytes(b);
        }
        StringBuilder sb = new StringBuilder(byteLen * 2);
        for (int i = 0; i < b.Length; i++) sb.Append(b[i].ToString("x2"));
        return sb.ToString();
    }

    private static string HashPassword(string password)
    {
        string salt = RandomHex(16);
        string hash = ComputeSaltedHash(password, salt);
        return salt + ":" + hash;
    }

    private static string ComputeSaltedHash(string password, string salt)
    {
        using (SHA256 sha = SHA256.Create())
        {
            byte[] data = Encoding.UTF8.GetBytes(salt + ":" + password);
            for (int r = 0; r < 1000; r++)
            {
                data = sha.ComputeHash(data);
            }
            StringBuilder sb = new StringBuilder(data.Length * 2);
            for (int i = 0; i < data.Length; i++) sb.Append(data[i].ToString("x2"));
            return sb.ToString();
        }
    }

    private static bool VerifyPassword(string password, string stored)
    {
        if (string.IsNullOrEmpty(stored)) return false;
        int idx = stored.IndexOf(':');
        if (idx <= 0) return false;
        string salt = stored.Substring(0, idx);
        string expected = stored.Substring(idx + 1);
        string actual = ComputeSaltedHash(password, salt);
        if (expected.Length != actual.Length) return false;
        int diff = 0;
        for (int i = 0; i < expected.Length; i++) diff |= expected[i] ^ actual[i];
        return diff == 0;
    }

    private void LoadAccounts()
    {
        lock (_stateLock)
        {
            _accountsById.Clear();
            _accountsByLower.Clear();
            try
            {
                if (!File.Exists(_accountsPath)) return;
                string txt = File.ReadAllText(_accountsPath, Encoding.UTF8);
                MatchCollection mc = Regex.Matches(txt, "\\{[^\\{\\}]+\\}");
                foreach (Match m in mc)
                {
                    string obj = m.Value;
                    string id = ExtractJsonString(obj, "id");
                    string username = ExtractJsonString(obj, "username");
                    string pHash = ExtractJsonString(obj, "passwordHash");
                    string b64 = ExtractJsonString(obj, "gameStateB64");
                    if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(username)) continue;
                    string gsJson = "{}";
                    if (!string.IsNullOrEmpty(b64))
                    {
                        try { gsJson = Encoding.UTF8.GetString(Convert.FromBase64String(b64)); } catch { gsJson = "{}"; }
                    }
                    AccountRecord rec = new AccountRecord();
                    rec.Id = id;
                    rec.Username = username;
                    rec.UsernameLower = username.ToLowerInvariant();
                    rec.PasswordHash = pHash;
                    rec.GameStateJson = gsJson;
                    _accountsById[rec.Id] = rec;
                    _accountsByLower[rec.UsernameLower] = rec;
                }
            }
            catch { }
        }
    }

    private void SaveAccountsUnlocked()
    {
        try
        {
            StringBuilder sb = new StringBuilder("[\n");
            int idx = 0;
            foreach (var kv in _accountsById)
            {
                AccountRecord r = kv.Value;
                if (idx > 0) sb.Append(",\n");
                idx++;
                string b64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(string.IsNullOrEmpty(r.GameStateJson) ? "{}" : r.GameStateJson));
                sb.Append("{\"id\":\"").Append(EscapeJson(r.Id))
                  .Append("\",\"username\":\"").Append(EscapeJson(r.Username))
                  .Append("\",\"passwordHash\":\"").Append(EscapeJson(r.PasswordHash))
                  .Append("\",\"gameStateB64\":\"").Append(b64).Append("\"}");
            }
            sb.Append("\n]");
            File.WriteAllText(_accountsPath, sb.ToString(), Encoding.UTF8);
        }
        catch { }
    }

    private AccountRecord ResolveSessionAccount(string token)
    {
        if (string.IsNullOrEmpty(token)) return null;
        lock (_stateLock)
        {
            SessionRecord s;
            if (!_sessions.TryGetValue(token, out s)) return null;
            if (s.ExpiresAt < DateTime.UtcNow)
            {
                _sessions.Remove(token);
                return null;
            }
            AccountRecord rec;
            if (_accountsById.TryGetValue(s.UserId, out rec)) return rec;
            return null;
        }
    }

    private string CreateSessionUnlocked(string userId)
    {
        string token = RandomHex(32);
        SessionRecord s = new SessionRecord();
        s.Token = token;
        s.UserId = userId;
        s.ExpiresAt = DateTime.UtcNow.AddDays(30);
        _sessions[token] = s;
        return token;
    }

    private void WriteJson(NetworkStream stream, string status, string json)
    {
        WriteHttpResponse(stream, status, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(json));
    }

    private void HandleAuthSignup(NetworkStream stream, string bodyStr)
    {
        string username = ExtractJsonString(bodyStr, "username");
        string password = ExtractJsonString(bodyStr, "password");
        if (username != null) username = username.Trim();
        if (string.IsNullOrEmpty(username) || username.Length < 2 || username.Length > 18)
        {
            WriteJson(stream, "400 Bad Request", "{\"ok\":false,\"message\":\"아이디는 2~18자로 입력해 주세요.\"}");
            return;
        }
        if (!Regex.IsMatch(username, "^[a-zA-Z0-9\\uAC00-\\uD7A3_-]+$"))
        {
            WriteJson(stream, "400 Bad Request", "{\"ok\":false,\"message\":\"아이디는 한글, 영문, 숫자, _, - 만 사용할 수 있습니다.\"}");
            return;
        }
        if (string.IsNullOrEmpty(password) || password.Length < 4 || password.Length > 64)
        {
            WriteJson(stream, "400 Bad Request", "{\"ok\":false,\"message\":\"비밀번호는 4자 이상 입력해 주세요.\"}");
            return;
        }

        string initState = ExtractJsonObject(bodyStr, "initialState");
        if (string.IsNullOrEmpty(initState)) initState = "{}";
        string lower = username.ToLowerInvariant();
        AccountRecord rec;
        string token;

        lock (_stateLock)
        {
            if (_accountsByLower.ContainsKey(lower))
            {
                WriteJson(stream, "409 Conflict", "{\"ok\":false,\"message\":\"이미 사용 중인 아이디입니다.\"}");
                return;
            }
            rec = new AccountRecord();
            rec.Id = "U_" + RandomHex(6).ToUpperInvariant();
            rec.Username = username;
            rec.UsernameLower = lower;
            rec.PasswordHash = HashPassword(password);
            rec.GameStateJson = initState;
            _accountsById[rec.Id] = rec;
            _accountsByLower[lower] = rec;
            SaveAccountsUnlocked();
            token = CreateSessionUnlocked(rec.Id);
        }

        int rating = ExtractJsonInt(bodyStr, "summaryRating", 1200);
        int wins = ExtractJsonInt(bodyStr, "summaryWins", 0);
        int losses = ExtractJsonInt(bodyStr, "summaryLosses", 0);
        int draws = ExtractJsonInt(bodyStr, "summaryDraws", 0);
        UpsertLeaderboard(rec.Id, rec.Username, rating, wins, losses, draws);

        string resp = "{\"ok\":true,\"token\":\"" + EscapeJson(token) + "\",\"user\":{\"id\":\"" + EscapeJson(rec.Id) + "\",\"username\":\"" + EscapeJson(rec.Username) + "\"},\"gameState\":" + rec.GameStateJson + "}";
        WriteJson(stream, "201 Created", resp);
    }

    private void HandleAuthLogin(NetworkStream stream, string bodyStr)
    {
        string username = ExtractJsonString(bodyStr, "username");
        string password = ExtractJsonString(bodyStr, "password");
        if (username != null) username = username.Trim();
        if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password))
        {
            WriteJson(stream, "400 Bad Request", "{\"ok\":false,\"message\":\"아이디와 비밀번호를 입력해 주세요.\"}");
            return;
        }

        string lower = username.ToLowerInvariant();
        AccountRecord rec = null;
        string token = null;
        lock (_stateLock)
        {
            if (!_accountsByLower.TryGetValue(lower, out rec) || !VerifyPassword(password, rec.PasswordHash))
            {
                WriteJson(stream, "401 Unauthorized", "{\"ok\":false,\"message\":\"아이디 또는 비밀번호가 일치하지 않습니다.\"}");
                return;
            }
            token = CreateSessionUnlocked(rec.Id);
        }

        string gs = string.IsNullOrEmpty(rec.GameStateJson) ? "{}" : rec.GameStateJson;
        string resp = "{\"ok\":true,\"token\":\"" + EscapeJson(token) + "\",\"user\":{\"id\":\"" + EscapeJson(rec.Id) + "\",\"username\":\"" + EscapeJson(rec.Username) + "\"},\"gameState\":" + gs + "}";
        WriteJson(stream, "200 OK", resp);
    }

    private void HandleAuthLogout(NetworkStream stream, string token)
    {
        if (!string.IsNullOrEmpty(token))
        {
            lock (_stateLock) { _sessions.Remove(token); }
        }
        WriteJson(stream, "200 OK", "{\"ok\":true}");
    }

    private void HandleCloudMe(NetworkStream stream, string token)
    {
        AccountRecord rec = ResolveSessionAccount(token);
        if (rec == null)
        {
            WriteJson(stream, "401 Unauthorized", "{\"ok\":false,\"message\":\"로그인이 필요합니다.\"}");
            return;
        }
        string gs = string.IsNullOrEmpty(rec.GameStateJson) ? "{}" : rec.GameStateJson;
        string resp = "{\"ok\":true,\"user\":{\"id\":\"" + EscapeJson(rec.Id) + "\",\"username\":\"" + EscapeJson(rec.Username) + "\"},\"gameState\":" + gs + "}";
        WriteJson(stream, "200 OK", resp);
    }

    private void HandleCloudSave(NetworkStream stream, string token, string bodyStr)
    {
        AccountRecord rec = ResolveSessionAccount(token);
        if (rec == null)
        {
            WriteJson(stream, "401 Unauthorized", "{\"ok\":false,\"message\":\"로그인 세션이 만료되었습니다.\"}");
            return;
        }
        string gs = ExtractJsonObject(bodyStr, "gameState");
        if (string.IsNullOrEmpty(gs))
        {
            WriteJson(stream, "400 Bad Request", "{\"ok\":false,\"message\":\"저장할 데이터가 없습니다.\"}");
            return;
        }
        lock (_stateLock)
        {
            rec.GameStateJson = gs;
            SaveAccountsUnlocked();
        }
        string sName = ExtractJsonString(bodyStr, "summaryName");
        if (string.IsNullOrEmpty(sName)) sName = rec.Username;
        int rating = ExtractJsonInt(bodyStr, "summaryRating", 1200);
        int wins = ExtractJsonInt(bodyStr, "summaryWins", 0);
        int losses = ExtractJsonInt(bodyStr, "summaryLosses", 0);
        int draws = ExtractJsonInt(bodyStr, "summaryDraws", 0);
        UpsertLeaderboard(rec.Id, sName, rating, wins, losses, draws);

        WriteJson(stream, "200 OK", "{\"ok\":true}");
    }

    private string ReadHttpHeader(NetworkStream stream)
    {
        MemoryStream ms = new MemoryStream();
        byte[] buf = new byte[1];
        int matchState = 0;
        while (ms.Length < 16384)
        {
            int r = stream.Read(buf, 0, 1);
            if (r <= 0) break;
            byte b = buf[0];
            ms.WriteByte(b);
            if ((matchState == 0 || matchState == 2) && b == (byte)'\r') matchState++;
            else if ((matchState == 1 || matchState == 3) && b == (byte)'\n') matchState++;
            else matchState = (b == (byte)'\r') ? 1 : 0;

            if (matchState == 4)
            {
                return Encoding.UTF8.GetString(ms.ToArray());
            }
        }
        return null;
    }

    private void ServeServerInfo(NetworkStream stream)
    {
        List<string> ips = GetLanIPv4Addresses();
        StringBuilder sb = new StringBuilder();
        sb.Append("{\"port\":").Append(_port).Append(",\"lanIps\":[");
        for (int i = 0; i < ips.Count; i++)
        {
            if (i > 0) sb.Append(",");
            sb.Append("\"").Append(EscapeJson(ips[i])).Append("\"");
        }
        int qCount;
        lock (_stateLock) { qCount = _matchQueue.Count; }
        sb.Append("],\"onlinePlayers\":").Append(_clients.Count);
        sb.Append(",\"queueCount\":").Append(qCount);
        sb.Append(",\"rooms\":").Append(BuildRoomListJson()).Append("}");
        WriteHttpResponse(stream, "200 OK", "application/json; charset=utf-8", Encoding.UTF8.GetBytes(sb.ToString()));
    }

    public static List<string> GetLanIPv4Addresses()
    {
        List<string> list = new List<string>();
        try
        {
            foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                foreach (UnicastIPAddressInformation ip in ni.GetIPProperties().UnicastAddresses)
                {
                    if (ip.Address.AddressFamily == AddressFamily.InterNetwork)
                    {
                        string s = ip.Address.ToString();
                        if (!s.StartsWith("169.254.")) list.Add(s);
                    }
                }
            }
        }
        catch { }
        if (list.Count == 0) list.Add("127.0.0.1");
        return list;
    }

    private void ServeStaticFile(NetworkStream stream, string method, string urlPath)
    {
        string clean = Uri.UnescapeDataString(urlPath);
        if (clean == "/" || string.IsNullOrEmpty(clean)) clean = "/index.html";
        clean = clean.Replace('/', Path.DirectorySeparatorChar).TrimStart(Path.DirectorySeparatorChar);
        string fullPath = Path.GetFullPath(Path.Combine(_rootDir, clean));

        if (!fullPath.StartsWith(_rootDir, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
        {
            WriteHttpResponse(stream, "404 Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("404 Not Found"));
            return;
        }

        string ext = Path.GetExtension(fullPath).ToLowerInvariant();
        string mime = "application/octet-stream";
        if (ext == ".html") mime = "text/html; charset=utf-8";
        else if (ext == ".js" || ext == ".mjs") mime = "application/javascript; charset=utf-8";
        else if (ext == ".css") mime = "text/css; charset=utf-8";
        else if (ext == ".json" || ext == ".webmanifest") mime = "application/json; charset=utf-8";
        else if (ext == ".svg") mime = "image/svg+xml";
        else if (ext == ".png") mime = "image/png";
        else if (ext == ".jpg" || ext == ".jpeg") mime = "image/jpeg";
        else if (ext == ".ico") mime = "image/x-icon";

        byte[] content = (method == "HEAD") ? new byte[0] : File.ReadAllBytes(fullPath);
        WriteHttpResponse(stream, "200 OK", mime, content);
    }

    private void WriteHttpResponse(NetworkStream stream, string status, string contentType, byte[] body)
    {
        StringBuilder hdr = new StringBuilder();
        hdr.Append("HTTP/1.1 ").Append(status).Append("\r\n");
        hdr.Append("Content-Type: ").Append(contentType).Append("\r\n");
        hdr.Append("Content-Length: ").Append(body.Length).Append("\r\n");
        hdr.Append("Cache-Control: no-cache\r\n");
        hdr.Append("Access-Control-Allow-Origin: *\r\n");
        hdr.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        hdr.Append("Access-Control-Allow-Headers: Content-Type, Authorization\r\n");
        hdr.Append("Connection: close\r\n\r\n");
        byte[] hdrBytes = Encoding.ASCII.GetBytes(hdr.ToString());
        stream.Write(hdrBytes, 0, hdrBytes.Length);
        if (body.Length > 0) stream.Write(body, 0, body.Length);
        stream.Flush();
    }

    private void HandleWebSocket(TcpClient tcp, NetworkStream stream, string secKey)
    {
        string acceptKey;
        using (SHA1 sha1 = SHA1.Create())
        {
            byte[] hash = sha1.ComputeHash(Encoding.ASCII.GetBytes(secKey.Trim() + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"));
            acceptKey = Convert.ToBase64String(hash);
        }

        string handshake =
            "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            "Sec-WebSocket-Accept: " + acceptKey + "\r\n\r\n";
        byte[] hsBytes = Encoding.ASCII.GetBytes(handshake);
        stream.Write(hsBytes, 0, hsBytes.Length);
        stream.Flush();

        string clientId = "C" + Interlocked.Increment(ref _nextId).ToString();
        ClientSession session = new ClientSession();
        session.Id = clientId;
        session.Stream = stream;
        session.Tcp = tcp;
        _clients[clientId] = session;

        SendWsText(session, "{\"type\":\"welcome\",\"clientId\":\"" + clientId + "\",\"onlinePlayers\":" + _clients.Count + ",\"rooms\":" + BuildRoomListJson() + "}");
        BroadcastOnlineStats();

        MemoryStream fragBuffer = new MemoryStream();
        int fragOpcode = 0;

        try
        {
            byte[] hdr2 = new byte[2];
            while (_running && session.Connected)
            {
                if (!ReadExact(stream, hdr2, 0, 2)) break;
                bool fin = (hdr2[0] & 0x80) != 0;
                int opcode = hdr2[0] & 0x0F;
                bool masked = (hdr2[1] & 0x80) != 0;
                long payloadLen = hdr2[1] & 0x7F;

                if (payloadLen == 126)
                {
                    byte[] ext = new byte[2];
                    if (!ReadExact(stream, ext, 0, 2)) break;
                    payloadLen = (ext[0] << 8) | ext[1];
                }
                else if (payloadLen == 127)
                {
                    byte[] ext = new byte[8];
                    if (!ReadExact(stream, ext, 0, 8)) break;
                    payloadLen = 0;
                    for (int i = 0; i < 8; i++) payloadLen = (payloadLen << 8) | ext[i];
                }

                if (payloadLen < 0 || payloadLen > 524288) break;

                byte[] maskKey = null;
                if (masked)
                {
                    maskKey = new byte[4];
                    if (!ReadExact(stream, maskKey, 0, 4)) break;
                }

                byte[] payload = new byte[(int)payloadLen];
                if (payloadLen > 0 && !ReadExact(stream, payload, 0, (int)payloadLen)) break;

                if (masked && maskKey != null)
                {
                    for (int i = 0; i < payload.Length; i++)
                        payload[i] ^= maskKey[i & 3];
                }

                if (opcode == 0x8)
                {
                    SendWsFrame(session, 0x8, new byte[0]);
                    break;
                }
                else if (opcode == 0x9)
                {
                    SendWsFrame(session, 0xA, payload);
                    continue;
                }
                else if (opcode == 0xA)
                {
                    continue;
                }

                if (opcode != 0) fragOpcode = opcode;
                fragBuffer.Write(payload, 0, payload.Length);

                if (fin)
                {
                    if (fragOpcode == 0x1)
                    {
                        string msg = Encoding.UTF8.GetString(fragBuffer.ToArray());
                        ProcessClientMessage(session, msg);
                    }
                    fragBuffer.SetLength(0);
                }
            }
        }
        catch { }
        finally
        {
            session.Connected = false;
            ClientSession removed;
            _clients.TryRemove(clientId, out removed);
            RemoveFromQueue(clientId);
            LeaveCurrentRoom(session, true);
            BroadcastOnlineStats();
            try { tcp.Close(); } catch { }
        }
    }

    private void ProcessClientMessage(ClientSession session, string msg)
    {
        string type = ExtractJsonString(msg, "type");
        if (string.IsNullOrEmpty(type)) return;

        if (type == "hello")
        {
            string pid = ExtractJsonString(msg, "playerId");
            string name = ExtractJsonString(msg, "name");
            string avatar = ExtractJsonString(msg, "avatar");
            int rating = ExtractJsonInt(msg, "rating", 1200);
            string deckObj = ExtractJsonObject(msg, "deck");
            if (!string.IsNullOrEmpty(pid)) session.PlayerId = pid;
            if (!string.IsNullOrEmpty(name)) session.Name = name;
            if (!string.IsNullOrEmpty(avatar)) session.Avatar = avatar;
            session.Rating = rating;
            if (!string.IsNullOrEmpty(deckObj)) session.DeckJson = deckObj;
            SendWsText(session, "{\"type\":\"hello_ok\",\"onlinePlayers\":" + _clients.Count + ",\"rooms\":" + BuildRoomListJson() + "}");
            return;
        }

        if (type == "list_rooms")
        {
            SendWsText(session, "{\"type\":\"room_list\",\"rooms\":" + BuildRoomListJson() + ",\"onlinePlayers\":" + _clients.Count + "}");
            return;
        }

        if (type == "join_queue")
        {
            string tc = ExtractJsonString(msg, "timeControl");
            if (string.IsNullOrEmpty(tc)) tc = "5+0";
            int timeMs = ExtractJsonInt(msg, "timeMs", 300000);
            int incMs = ExtractJsonInt(msg, "incrementMs", 0);
            int budgetCap = ExtractJsonInt(msg, "budgetCap", 39);
            string deckObj = ExtractJsonObject(msg, "deck");
            if (!string.IsNullOrEmpty(deckObj)) session.DeckJson = deckObj;

            LeaveCurrentRoom(session, false);
            RemoveFromQueue(session.Id);

            QueueEntry opponentEntry = null;
            lock (_stateLock)
            {
                for (int i = 0; i < _matchQueue.Count; i++)
                {
                    QueueEntry cand = _matchQueue[i];
                    if (cand.ClientId != session.Id && cand.TimeControl == tc && cand.BudgetCap == budgetCap)
                    {
                        ClientSession peerCheck;
                        if (_clients.TryGetValue(cand.ClientId, out peerCheck) && peerCheck.Connected)
                        {
                            opponentEntry = cand;
                            _matchQueue.RemoveAt(i);
                            break;
                        }
                    }
                }

                if (opponentEntry == null)
                {
                    QueueEntry qe = new QueueEntry();
                    qe.ClientId = session.Id;
                    qe.TimeControl = tc;
                    qe.TimeMs = timeMs;
                    qe.IncrementMs = incMs;
                    qe.BudgetCap = budgetCap;
                    qe.DeckJson = session.DeckJson;
                    qe.EnqueuedAt = DateTime.UtcNow;
                    _matchQueue.Add(qe);
                }
            }

            if (opponentEntry == null)
            {
                SendWsText(session, "{\"type\":\"queue_joined\",\"timeControl\":\"" + EscapeJson(tc) + "\",\"queueCount\":" + GetQueueCount() + "}");
                BroadcastOnlineStats();
            }
            else
            {
                ClientSession opp;
                if (_clients.TryGetValue(opponentEntry.ClientId, out opp))
                {
                    StartMatchedGame(opp, opponentEntry.DeckJson, session, session.DeckJson, tc, timeMs, incMs, budgetCap, true);
                }
            }
            return;
        }

        if (type == "leave_queue")
        {
            RemoveFromQueue(session.Id);
            SendWsText(session, "{\"type\":\"queue_left\"}");
            BroadcastOnlineStats();
            return;
        }

        if (type == "create_room")
        {
            string tc = ExtractJsonString(msg, "timeControl");
            if (string.IsNullOrEmpty(tc)) tc = "5+0";
            int timeMs = ExtractJsonInt(msg, "timeMs", 300000);
            int incMs = ExtractJsonInt(msg, "incrementMs", 0);
            int budgetCap = ExtractJsonInt(msg, "budgetCap", 39);
            bool isPublic = ExtractJsonBool(msg, "isPublic", true);
            bool isRated = ExtractJsonBool(msg, "isRated", true);
            string deckObj = ExtractJsonObject(msg, "deck");
            if (!string.IsNullOrEmpty(deckObj)) session.DeckJson = deckObj;

            RemoveFromQueue(session.Id);
            LeaveCurrentRoom(session, false);

            string code = GenerateRoomCode();
            RoomInfo room = new RoomInfo();
            room.Code = code;
            room.MatchId = "M" + Interlocked.Increment(ref _nextMatchId).ToString();
            room.HostId = session.Id;
            room.WhiteClientId = session.Id;
            room.WhiteDeckJson = session.DeckJson;
            room.TimeControl = tc;
            room.TimeMs = timeMs;
            room.IncrementMs = incMs;
            room.BudgetCap = budgetCap;
            room.IsPublic = isPublic;
            room.IsRated = isRated;
            _rooms[code] = room;
            session.RoomCode = code;

            SendWsText(session, "{\"type\":\"room_created\",\"code\":\"" + code + "\",\"timeControl\":\"" + EscapeJson(tc) + "\",\"budgetCap\":" + budgetCap + ",\"isPublic\":" + (isPublic ? "true" : "false") + "}");
            BroadcastRoomListToLobby();
            return;
        }

        if (type == "join_room")
        {
            string code = ExtractJsonString(msg, "code");
            if (string.IsNullOrEmpty(code))
            {
                SendWsText(session, "{\"type\":\"error\",\"message\":\"방 코드를 입력해 주세요.\"}");
                return;
            }
            code = code.Trim().ToUpperInvariant();
            string deckObj = ExtractJsonObject(msg, "deck");
            if (!string.IsNullOrEmpty(deckObj)) session.DeckJson = deckObj;

            RoomInfo room;
            if (!_rooms.TryGetValue(code, out room))
            {
                SendWsText(session, "{\"type\":\"error\",\"message\":\"존재하지 않는 방 코드입니다: " + EscapeJson(code) + "\"}");
                return;
            }

            ClientSession host = null;
            lock (_stateLock)
            {
                if (room.Started || !string.IsNullOrEmpty(room.BlackClientId))
                {
                    SendWsText(session, "{\"type\":\"error\",\"message\":\"이미 대국이 진행 중인 방입니다.\"}");
                    return;
                }
                if (room.HostId == session.Id)
                {
                    SendWsText(session, "{\"type\":\"error\",\"message\":\"본인이 만든 방에는 참가할 수 없습니다.\"}");
                    return;
                }
                if (!_clients.TryGetValue(room.HostId, out host) || !host.Connected)
                {
                    RoomInfo dummy;
                    _rooms.TryRemove(code, out dummy);
                    SendWsText(session, "{\"type\":\"error\",\"message\":\"방장이 연결을 종료했습니다.\"}");
                    return;
                }
                RemoveFromQueue(session.Id);
                LeaveCurrentRoom(session, false);
                room.BlackClientId = session.Id;
                room.BlackDeckJson = session.DeckJson;
                room.Started = true;
                session.RoomCode = code;
            }

            BroadcastMatchStart(room, host, session);
            BroadcastRoomListToLobby();
            return;
        }

        if (type == "leave_room")
        {
            LeaveCurrentRoom(session, true);
            BroadcastRoomListToLobby();
            return;
        }

        if (type == "game_move")
        {
            if (string.IsNullOrEmpty(session.RoomCode)) return;
            RoomInfo room;
            if (!_rooms.TryGetValue(session.RoomCode, out room)) return;
            ClientSession opp = GetOpponent(room, session.Id);
            if (opp != null)
            {
                SendWsText(opp, msg);
            }
            return;
        }

        if (type == "game_action")
        {
            if (string.IsNullOrEmpty(session.RoomCode)) return;
            RoomInfo room;
            if (!_rooms.TryGetValue(session.RoomCode, out room)) return;
            string action = ExtractJsonString(msg, "action");
            ClientSession opp = GetOpponent(room, session.Id);

            if (action == "chat" || action == "offer_draw" || action == "decline_draw")
            {
                if (opp != null) SendWsText(opp, msg);
                return;
            }

            if (action == "resign" || action == "accept_draw" || action == "timeout" || action == "game_over")
            {
                if (opp != null) SendWsText(opp, msg);
                if (!room.Finished)
                {
                    room.Finished = true;
                    string winner = ExtractJsonString(msg, "winner");
                    if (action == "resign")
                    {
                        winner = (room.WhiteClientId == session.Id) ? "b" : "w";
                    }
                    else if (action == "accept_draw")
                    {
                        winner = "draw";
                    }
                    if (room.IsRated && !string.IsNullOrEmpty(winner))
                    {
                        ApplyRatedResult(room, winner);
                    }
                }
                return;
            }

            if (action == "rematch_request")
            {
                bool bothReady = false;
                lock (_stateLock)
                {
                    if (room.RematchVotes.IndexOf(session.Id, StringComparison.Ordinal) < 0)
                    {
                        room.RematchVotes = string.IsNullOrEmpty(room.RematchVotes) ? session.Id : (room.RematchVotes + "," + session.Id);
                    }
                    string[] votes = room.RematchVotes.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries);
                    if (votes.Length >= 2)
                    {
                        bothReady = true;
                        room.RematchVotes = "";
                        room.Finished = false;
                        string tmpId = room.WhiteClientId;
                        room.WhiteClientId = room.BlackClientId;
                        room.BlackClientId = tmpId;
                        string tmpDeck = room.WhiteDeckJson;
                        room.WhiteDeckJson = room.BlackDeckJson;
                        room.BlackDeckJson = tmpDeck;
                        room.MatchId = "M" + Interlocked.Increment(ref _nextMatchId).ToString();
                    }
                }
                if (bothReady)
                {
                    ClientSession wClient;
                    ClientSession bClient;
                    if (_clients.TryGetValue(room.WhiteClientId, out wClient) && _clients.TryGetValue(room.BlackClientId, out bClient))
                    {
                        BroadcastMatchStart(room, wClient, bClient);
                    }
                }
                else if (opp != null)
                {
                    SendWsText(opp, "{\"type\":\"game_action\",\"action\":\"rematch_offered\",\"fromName\":\"" + EscapeJson(session.Name) + "\"}");
                }
                return;
            }
        }
    }

    private void StartMatchedGame(ClientSession p1, string d1, ClientSession p2, string d2, string tc, int timeMs, int incMs, int budgetCap, bool isRated)
    {
        bool swap;
        lock (_stateLock) { swap = _rng.Next(2) == 1; }
        ClientSession w = swap ? p2 : p1;
        ClientSession b = swap ? p1 : p2;
        string wDeck = swap ? d2 : d1;
        string bDeck = swap ? d1 : d2;

        string code = GenerateRoomCode();
        RoomInfo room = new RoomInfo();
        room.Code = code;
        room.MatchId = "M" + Interlocked.Increment(ref _nextMatchId).ToString();
        room.HostId = w.Id;
        room.WhiteClientId = w.Id;
        room.BlackClientId = b.Id;
        room.WhiteDeckJson = wDeck;
        room.BlackDeckJson = bDeck;
        room.TimeControl = tc;
        room.TimeMs = timeMs;
        room.IncrementMs = incMs;
        room.BudgetCap = budgetCap;
        room.IsPublic = false;
        room.IsRated = isRated;
        room.Started = true;

        _rooms[code] = room;
        w.RoomCode = code;
        b.RoomCode = code;

        BroadcastMatchStart(room, w, b);
        BroadcastOnlineStats();
    }

    private void BroadcastMatchStart(RoomInfo room, ClientSession w, ClientSession b)
    {
        string common =
            "\"matchId\":\"" + EscapeJson(room.MatchId) + "\"" +
            ",\"roomCode\":\"" + EscapeJson(room.Code) + "\"" +
            ",\"timeControl\":\"" + EscapeJson(room.TimeControl) + "\"" +
            ",\"timeMs\":" + room.TimeMs +
            ",\"incrementMs\":" + room.IncrementMs +
            ",\"budgetCap\":" + room.BudgetCap +
            ",\"isRated\":" + (room.IsRated ? "true" : "false") +
            ",\"whitePlayer\":{\"id\":\"" + EscapeJson(w.PlayerId) + "\",\"name\":\"" + EscapeJson(w.Name) + "\",\"rating\":" + w.Rating + ",\"avatar\":\"" + EscapeJson(w.Avatar) + "\"}" +
            ",\"blackPlayer\":{\"id\":\"" + EscapeJson(b.PlayerId) + "\",\"name\":\"" + EscapeJson(b.Name) + "\",\"rating\":" + b.Rating + ",\"avatar\":\"" + EscapeJson(b.Avatar) + "\"}" +
            ",\"whiteDeck\":" + (string.IsNullOrEmpty(room.WhiteDeckJson) ? "{}" : room.WhiteDeckJson) +
            ",\"blackDeck\":" + (string.IsNullOrEmpty(room.BlackDeckJson) ? "{}" : room.BlackDeckJson);

        SendWsText(w, "{\"type\":\"match_start\",\"yourColor\":\"w\"," + common + "}");
        SendWsText(b, "{\"type\":\"match_start\",\"yourColor\":\"b\"," + common + "}");
    }

    private void ApplyRatedResult(RoomInfo room, string winner)
    {
        ClientSession w;
        ClientSession b;
        if (!_clients.TryGetValue(room.WhiteClientId, out w)) return;
        if (!_clients.TryGetValue(room.BlackClientId, out b)) return;

        double expectedW = 1.0 / (1.0 + Math.Pow(10.0, (b.Rating - w.Rating) / 400.0));
        double scoreW = (winner == "w") ? 1.0 : ((winner == "draw") ? 0.5 : 0.0);
        int deltaW = (int)Math.Round(32.0 * (scoreW - expectedW));
        int deltaB = -deltaW;

        w.Rating = Math.Max(100, w.Rating + deltaW);
        b.Rating = Math.Max(100, b.Rating + deltaB);

        string payload = "{\"type\":\"rating_update\",\"winner\":\"" + EscapeJson(winner) + "\",\"whiteRating\":" + w.Rating + ",\"whiteDelta\":" + deltaW + ",\"blackRating\":" + b.Rating + ",\"blackDelta\":" + deltaB + "}";
        SendWsText(w, payload);
        SendWsText(b, payload);
    }

    private ClientSession GetOpponent(RoomInfo room, string myClientId)
    {
        string oppId = (room.WhiteClientId == myClientId) ? room.BlackClientId : room.WhiteClientId;
        if (string.IsNullOrEmpty(oppId)) return null;
        ClientSession opp;
        if (_clients.TryGetValue(oppId, out opp)) return opp;
        return null;
    }

    private void RemoveFromQueue(string clientId)
    {
        lock (_stateLock)
        {
            for (int i = _matchQueue.Count - 1; i >= 0; i--)
            {
                if (_matchQueue[i].ClientId == clientId) _matchQueue.RemoveAt(i);
            }
        }
    }

    private int GetQueueCount()
    {
        lock (_stateLock) { return _matchQueue.Count; }
    }

    private void LeaveCurrentRoom(ClientSession session, bool notifyOpponent)
    {
        if (string.IsNullOrEmpty(session.RoomCode)) return;
        string code = session.RoomCode;
        session.RoomCode = null;
        RoomInfo room;
        if (!_rooms.TryGetValue(code, out room)) return;

        ClientSession opp = GetOpponent(room, session.Id);
        if (notifyOpponent && opp != null && opp.Connected && room.Started && !room.Finished)
        {
            room.Finished = true;
            string winner = (room.WhiteClientId == session.Id) ? "b" : "w";
            SendWsText(opp, "{\"type\":\"opponent_disconnected\",\"winner\":\"" + winner + "\"}");
            if (room.IsRated) ApplyRatedResult(room, winner);
            opp.RoomCode = null;
        }
        RoomInfo removed;
        _rooms.TryRemove(code, out removed);
    }

    private string GenerateRoomCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        lock (_stateLock)
        {
            for (int attempt = 0; attempt < 30; attempt++)
            {
                char[] buf = new char[4];
                for (int i = 0; i < 4; i++) buf[i] = chars[_rng.Next(chars.Length)];
                string code = new string(buf);
                if (!_rooms.ContainsKey(code)) return code;
            }
        }
        return "F" + (_nextMatchId % 999).ToString("000");
    }

    private void BroadcastOnlineStats()
    {
        string json = "{\"type\":\"online_stats\",\"onlinePlayers\":" + _clients.Count + ",\"queueCount\":" + GetQueueCount() + "}";
        foreach (var kv in _clients)
        {
            SendWsText(kv.Value, json);
        }
    }

    private void BroadcastRoomListToLobby()
    {
        string json = "{\"type\":\"room_list\",\"rooms\":" + BuildRoomListJson() + ",\"onlinePlayers\":" + _clients.Count + "}";
        foreach (var kv in _clients)
        {
            if (string.IsNullOrEmpty(kv.Value.RoomCode))
            {
                SendWsText(kv.Value, json);
            }
        }
    }

    private string BuildRoomListJson()
    {
        StringBuilder sb = new StringBuilder("[");
        bool first = true;
        foreach (var kv in _rooms)
        {
            RoomInfo r = kv.Value;
            if (!r.IsPublic || r.Started) continue;
            ClientSession host;
            if (!_clients.TryGetValue(r.HostId, out host) || !host.Connected) continue;
            if (!first) sb.Append(",");
            first = false;
            sb.Append("{\"code\":\"").Append(EscapeJson(r.Code))
              .Append("\",\"hostName\":\"").Append(EscapeJson(host.Name))
              .Append("\",\"hostRating\":").Append(host.Rating)
              .Append(",\"timeControl\":\"").Append(EscapeJson(r.TimeControl))
              .Append("\",\"budgetCap\":").Append(r.BudgetCap)
              .Append(",\"isRated\":").Append(r.IsRated ? "true" : "false")
              .Append("}");
        }
        sb.Append("]");
        return sb.ToString();
    }

    private bool ReadExact(NetworkStream stream, byte[] buffer, int offset, int count)
    {
        int total = 0;
        while (total < count)
        {
            int r = stream.Read(buffer, offset + total, count - total);
            if (r <= 0) return false;
            total += r;
        }
        return true;
    }

    private void SendWsText(ClientSession session, string text)
    {
        if (session == null || !session.Connected) return;
        byte[] bytes = Encoding.UTF8.GetBytes(text);
        SendWsFrame(session, 0x1, bytes);
    }

    private void SendWsFrame(ClientSession session, byte opcode, byte[] payload)
    {
        if (session == null || !session.Connected) return;
        try
        {
            lock (session.WriteLock)
            {
                int len = payload.Length;
                byte[] header;
                if (len < 126)
                {
                    header = new byte[2];
                    header[0] = (byte)(0x80 | opcode);
                    header[1] = (byte)len;
                }
                else if (len <= 65535)
                {
                    header = new byte[4];
                    header[0] = (byte)(0x80 | opcode);
                    header[1] = 126;
                    header[2] = (byte)((len >> 8) & 0xFF);
                    header[3] = (byte)(len & 0xFF);
                }
                else
                {
                    header = new byte[10];
                    header[0] = (byte)(0x80 | opcode);
                    header[1] = 127;
                    long l = len;
                    for (int i = 9; i >= 2; i--)
                    {
                        header[i] = (byte)(l & 0xFF);
                        l >>= 8;
                    }
                }
                session.Stream.Write(header, 0, header.Length);
                if (len > 0) session.Stream.Write(payload, 0, len);
                session.Stream.Flush();
            }
        }
        catch
        {
            session.Connected = false;
        }
    }

    private static string ExtractJsonString(string json, string key)
    {
        Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
        if (!m.Success) return null;
        try { return Regex.Unescape(m.Groups[1].Value); } catch { return m.Groups[1].Value; }
    }

    private static int ExtractJsonInt(string json, string key, int defaultVal)
    {
        Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*(-?\\d+)");
        if (!m.Success) return defaultVal;
        int v;
        return int.TryParse(m.Groups[1].Value, out v) ? v : defaultVal;
    }

    private static bool ExtractJsonBool(string json, string key, bool defaultVal)
    {
        Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
        if (!m.Success) return defaultVal;
        return m.Groups[1].Value.Equals("true", StringComparison.OrdinalIgnoreCase);
    }

    private static string ExtractJsonObject(string json, string key)
    {
        Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*\\{");
        if (!m.Success) return null;
        int start = m.Index + m.Length - 1;
        int depth = 0;
        bool inStr = false;
        bool esc = false;
        for (int i = start; i < json.Length; i++)
        {
            char ch = json[i];
            if (inStr)
            {
                if (esc) esc = false;
                else if (ch == '\\') esc = true;
                else if (ch == '"') inStr = false;
            }
            else
            {
                if (ch == '"') inStr = true;
                else if (ch == '{') depth++;
                else if (ch == '}')
                {
                    depth--;
                    if (depth == 0) return json.Substring(start, i - start + 1);
                }
            }
        }
        return null;
    }

    private static string EscapeJson(string s)
    {
        if (string.IsNullOrEmpty(s)) return "";
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "\\r").Replace("\n", "\\n").Replace("\t", "\\t");
    }
}
"@

Add-Type -TypeDefinition $csharpSource -Language CSharp

$server = New-Object FairyChessServer($PublicDir, $LeaderboardFile, $Port)
$server.Start()

$lanIps = [FairyChessServer]::GetLanIPv4Addresses()
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  cheese.com - 108종 확장 체스 멀티플레이 서버  " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  로컬 접속 URL : http://localhost:$Port" -ForegroundColor Cyan
foreach ($ip in $lanIps) {
    Write-Host "  LAN 멀티 URL  : http://${ip}:$Port" -ForegroundColor Magenta
}
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "서버를 종료하려면 Ctrl+C를 누르세요." -ForegroundColor Gray

try {
    while ($true) {
        Start-Sleep -Seconds 2
    }
} finally {
    $server.Stop()
}
