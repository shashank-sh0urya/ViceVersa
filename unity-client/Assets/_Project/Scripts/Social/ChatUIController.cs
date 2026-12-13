using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using TMPro;
using UnityEngine;
using UnityEngine.UI;
using Viceverse.Core;
using Viceverse.Networking;

namespace Viceverse.Social
{
    public sealed class ChatUIController : MonoBehaviour
    {
        [SerializeField] private TMP_InputField messageInput;
        [SerializeField] private Button sendButton;
        [SerializeField] private TMP_Text chatTranscriptText;
        [SerializeField] private TMP_Text typingIndicatorText;

        private string _activeConversationId;
        private readonly List<ChatMessageDto> _messages = new List<ChatMessageDto>();

        [Serializable]
        private sealed class SuggestionsResponse
        {
            public string stage;
            public List<string> suggestions;
        }

        private void OnEnable()
        {
            if (sendButton != null) sendButton.onClick.AddListener(HandleSendClicked);
            if (SocialWebSocketClient.Instance != null)
            {
                SocialWebSocketClient.Instance.OnChatMessageReceived += HandleIncomingMessage;
                SocialWebSocketClient.Instance.OnTypingIndicatorReceived += HandleTypingIndicator;
            }
        }

        private void OnDisable()
        {
            if (sendButton != null) sendButton.onClick.RemoveListener(HandleSendClicked);
            if (SocialWebSocketClient.Instance != null)
            {
                SocialWebSocketClient.Instance.OnChatMessageReceived -= HandleIncomingMessage;
                SocialWebSocketClient.Instance.OnTypingIndicatorReceived -= HandleTypingIndicator;
            }
        }

        public async Task OpenConversationAsync(string conversationId)
        {
            _activeConversationId = conversationId;
            if (SocialWebSocketClient.Instance != null)
            {
                await SocialWebSocketClient.Instance.JoinConversationRoomAsync(conversationId);
            }
            if (BackendApiClient.Instance != null)
            {
                var history = await BackendApiClient.Instance.GetAsync<List<ChatMessageDto>>(
                    $"/api/v1/chat/conversations/{conversationId}/messages?limit=50");
                _messages.Clear();
                if (history != null) _messages.AddRange(history);
                RenderTranscript();
            }
        }

        public async Task<List<string>> LoadAiSuggestionsAsync(string venueContext = "Ocean Boulevard")
        {
            if (string.IsNullOrEmpty(_activeConversationId) || BackendApiClient.Instance == null)
            {
                return new List<string>();
            }
            var res = await BackendApiClient.Instance.PostAsync<SuggestionsResponse>(
                $"/api/v1/chat/conversations/{_activeConversationId}/suggestions",
                new { venueContext });
            return res?.suggestions ?? new List<string>();
        }

        private async void HandleSendClicked()
        {
            if (string.IsNullOrEmpty(_activeConversationId) || messageInput == null || BackendApiClient.Instance == null)
            {
                return;
            }
            string text = messageInput.text.Trim();
            if (string.IsNullOrEmpty(text)) return;

            messageInput.text = string.Empty;
            var saved = await BackendApiClient.Instance.PostAsync<ChatMessageDto>(
                $"/api/v1/chat/conversations/{_activeConversationId}/messages",
                new { body = text, kind = "text" });
            if (saved != null)
            {
                HandleIncomingMessage(saved);
            }
        }

        private void HandleIncomingMessage(ChatMessageDto msg)
        {
            if (msg.conversation_id != _activeConversationId) return;
            for (int i = 0; i < _messages.Count; i++)
            {
                if (_messages[i].id == msg.id) return;
            }
            _messages.Add(msg);
            RenderTranscript();
        }

        private void HandleTypingIndicator(string convId, string userId, bool isTyping)
        {
            if (convId != _activeConversationId || typingIndicatorText == null) return;
            typingIndicatorText.text = isTyping ? "Typing..." : string.Empty;
        }

        private void RenderTranscript()
        {
            if (chatTranscriptText == null) return;
            var lines = new System.Text.StringBuilder();
            for (int i = 0; i < _messages.Count; i++)
            {
                lines.AppendLine(_messages[i].body);
            }
            chatTranscriptText.text = lines.ToString();
        }
    }
}
