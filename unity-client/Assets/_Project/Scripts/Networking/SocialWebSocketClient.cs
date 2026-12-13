using System;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using UnityEngine;
using Viceverse.Core;

namespace Viceverse.Networking
{
    public sealed class SocialWebSocketClient : MonoBehaviour
    {
        public static SocialWebSocketClient Instance { get; private set; }

        public event Action<ChatMessageDto> OnChatMessageReceived;
        public event Action<string, string, bool> OnTypingIndicatorReceived;

        private ClientWebSocket _ws;
        private CancellationTokenSource _cts;
        private bool _connected;

        public bool IsConnected => _connected;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        public async Task ConnectAsync(string backendBaseUrl, string accessToken)
        {
            await DisconnectAsync();
            if (string.IsNullOrEmpty(accessToken)) return;

            _cts = new CancellationTokenSource();
            _ws = new ClientWebSocket();
            _ws.Options.SetRequestHeader("Authorization", $"Bearer {accessToken}");

            string wsUrl = backendBaseUrl
                .Replace("https://", "wss://")
                .Replace("http://", "ws://")
                .TrimEnd('/') + "/socket.io/?EIO=4&transport=websocket";

            try
            {
                await _ws.ConnectAsync(new Uri(wsUrl), _cts.Token);
                _connected = true;
                // Connect Socket.IO namespace /ws/v1/social with auth token
                await SendRawAsync($"40/ws/v1/social,{{\"token\":\"{accessToken}\"}}");
                _ = ReceiveLoopAsync(_cts.Token);
                _ = HeartbeatLoopAsync(_cts.Token);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[SocialWS] Connect failed: {ex.Message}");
                _connected = false;
            }
        }

        public async Task JoinConversationRoomAsync(string conversationId)
        {
            await EmitEventAsync("chat:join", new { conversationId });
        }

        public async Task SendTypingAsync(string conversationId, bool isTyping)
        {
            await EmitEventAsync("chat:typing", new { conversationId, isTyping });
        }

        public async Task EmitEventAsync(string eventName, object payload)
        {
            if (!_connected || _ws == null || _ws.State != WebSocketState.Open) return;
            string json = JsonConvert.SerializeObject(new[] { eventName, payload });
            await SendRawAsync($"42/ws/v1/social,{json}");
        }

        private async Task SendRawAsync(string text)
        {
            if (_ws == null || _ws.State != WebSocketState.Open || _cts == null) return;
            byte[] bytes = Encoding.UTF8.GetBytes(text);
            await _ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, _cts.Token);
        }

        private async Task HeartbeatLoopAsync(CancellationToken ct)
        {
            while (!ct.IsCancellationRequested && _connected)
            {
                await Task.Delay(25000, ct);
                await EmitEventAsync("presence:heartbeat", new { status = "online" });
            }
        }

        private async Task ReceiveLoopAsync(CancellationToken ct)
        {
            var buffer = new byte[8192];
            while (!ct.IsCancellationRequested && _ws != null && _ws.State == WebSocketState.Open)
            {
                var result = await _ws.ReceiveAsync(new ArraySegment<byte>(buffer), ct);
                if (result.MessageType == WebSocketMessageType.Close) break;

                string msg = Encoding.UTF8.GetString(buffer, 0, result.Count);
                if (msg == "2")
                {
                    await SendRawAsync("3"); // Engine.IO pong
                    continue;
                }
                if (msg.StartsWith("42/ws/v1/social,"))
                {
                    string arrayJson = msg.Substring("42/ws/v1/social,".Length);
                    DispatchSocketEvent(arrayJson);
                }
            }
            _connected = false;
        }

        private void DispatchSocketEvent(string arrayJson)
        {
            try
            {
                var parts = JsonConvert.DeserializeObject<object[]>(arrayJson);
                if (parts == null || parts.Length < 2) return;
                string eventName = parts[0]?.ToString();
                string payloadJson = parts[1]?.ToString();

                if (eventName == "chat:message" && payloadJson != null)
                {
                    var dto = JsonConvert.DeserializeObject<ChatMessageDto>(payloadJson);
                    if (dto != null) OnChatMessageReceived?.Invoke(dto);
                }
                else if (eventName == "chat:typing" && payloadJson != null)
                {
                    var typing = JsonConvert.DeserializeObject<TypingPacket>(payloadJson);
                    if (typing != null)
                    {
                        OnTypingIndicatorReceived?.Invoke(typing.conversationId, typing.userId, typing.isTyping);
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[SocialWS] Dispatch error: {ex.Message}");
            }
        }

        public async Task DisconnectAsync()
        {
            _connected = false;
            _cts?.Cancel();
            if (_ws != null && _ws.State == WebSocketState.Open)
            {
                await _ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "client_disconnect", CancellationToken.None);
            }
            _ws?.Dispose();
            _ws = null;
        }

        private void OnDestroy()
        {
            _ = DisconnectAsync();
        }

        [Serializable]
        private sealed class TypingPacket
        {
            public string conversationId;
            public string userId;
            public bool isTyping;
        }
    }
}
