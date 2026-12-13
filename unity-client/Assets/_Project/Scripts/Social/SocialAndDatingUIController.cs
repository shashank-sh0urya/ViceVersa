using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using TMPro;
using UnityEngine;
using Viceverse.Core;
using Viceverse.Networking;

namespace Viceverse.Social
{
    public sealed class SocialAndDatingUIController : MonoBehaviour
    {
        [SerializeField] private TMP_Text activeRelationshipHeader;
        [SerializeField] private TMP_Text notificationsText;

        private readonly List<RelationshipDto> _relationships = new List<RelationshipDto>();

        [Serializable]
        private sealed class RequestsEnvelope
        {
            public List<SocialRequestDto> incoming;
            public List<SocialRequestDto> outgoing;
        }

        public async Task SendConsentInviteAsync(string toUserId, string kind, string venueId = "", string targetStage = "")
        {
            if (BackendApiClient.Instance == null) return;
            await BackendApiClient.Instance.PostAsync<SocialRequestDto>("/api/v1/social/requests", new
            {
                toUserId,
                kind,
                venueId,
                targetStage
            });
            GameEvents.RaiseToastNotification($"Sent {kind.Replace('_', ' ')} request.");
        }

        public async Task RespondToInviteAsync(string requestId, string decision, string coupleTitle = "")
        {
            if (BackendApiClient.Instance == null) return;
            await BackendApiClient.Instance.PostAsync<object>($"/api/v1/social/requests/{requestId}/respond", new
            {
                decision,
                coupleTitle
            });
            await RefreshRelationshipsAsync();
        }

        public async Task TriggerCoupleActivityAsync(string relationshipId, string activityType, string venueId)
        {
            if (BackendApiClient.Instance == null) return;
            await BackendApiClient.Instance.PostAsync<object>($"/api/v1/social/relationships/{relationshipId}/activities", new
            {
                activityType,
                venueId
            });
            await RefreshRelationshipsAsync();
        }

        public async Task BlockAndReportPlayerAsync(string targetUserId, string reason, string details)
        {
            if (BackendApiClient.Instance == null) return;
            await BackendApiClient.Instance.PostAsync<object>("/api/v1/social/blocks", new { targetUserId });
            await BackendApiClient.Instance.PostAsync<object>("/api/v1/social/reports", new
            {
                reportedUserId = targetUserId,
                reason,
                details
            });
            GameEvents.RaiseToastNotification("Player blocked and safety report submitted.");
        }

        public async Task RefreshRelationshipsAsync()
        {
            if (BackendApiClient.Instance == null || !BackendApiClient.Instance.IsAuthenticated) return;
            var list = await BackendApiClient.Instance.GetAsync<List<RelationshipDto>>("/api/v1/social/relationships");
            _relationships.Clear();
            if (list != null) _relationships.AddRange(list);

            if (activeRelationshipHeader != null && _relationships.Count > 0)
            {
                RelationshipDto top = _relationships[0];
                activeRelationshipHeader.text = $"{top.partner_username} · {top.stage.Replace('_', ' ')} ({top.affinity_points} Affinity)";
                GameEvents.RaiseRelationshipUpdated(top.partner_id, top.stage);
            }
        }
    }
}
