using System;
using System.Collections.Generic;
using UnityEngine;

namespace Viceverse.Core
{
    public enum GraphicsQualityTier
    {
        Low = 0,
        Medium = 1,
        High = 2
    }

    public enum VehicleClass
    {
        Convertible = 0,
        SportsCar = 1,
        LuxurySedan = 2,
        Motorcycle = 3,
        Suv = 4
    }

    public enum RelationshipStage
    {
        Strangers = 0,
        Friends = 1,
        GettingCloser = 2,
        Dating = 3,
        VirtualCouple = 4
    }

    public enum PlayerPresenceState
    {
        Online = 0,
        Idle = 1,
        Offline = 2
    }

    [Serializable]
    public sealed class AuthTokensResponse
    {
        public string accessToken;
        public string refreshToken;
        public string expiresIn;
        public AuthenticatedUserSummary user;
    }

    [Serializable]
    public sealed class AuthenticatedUserSummary
    {
        public string id;
        public string username;
        public string role;
        public bool isAgeVerified;
    }

    [Serializable]
    public sealed class WorldEnterResponse
    {
        public DistrictDto district;
        public ShardDto shard;
        public string fusionAppId;
        public string fusionJoinToken;
        public long expiresAt;
    }

    [Serializable]
    public sealed class DistrictDto
    {
        public string id;
        public string name;
        public string vibe;
        public Vector3 spawnPosition;
        public List<string> venues;
    }

    [Serializable]
    public sealed class ShardDto
    {
        public string shardId;
        public string districtId;
        public string sessionName;
        public int playerCount;
        public int maxPlayers;
        public string region;
    }

    [Serializable]
    public sealed class FusionTicketPayload
    {
        public string uid;
        public string username;
        public string districtId;
        public string shardId;
        public string sessionName;
        public string equippedVehicleId;
        public string equippedVehicleColor;
        public List<string> ownedVehicleIds;
        public long exp;
    }

    [Serializable]
    public sealed class NearbyPlayerDto
    {
        public string user_id;
        public string username;
        public string bio;
        public string equipped_vehicle_id;
        public string equipped_vehicle_color;
        public string last_district_id;
        public string presence_status;
    }

    [Serializable]
    public sealed class SocialRequestDto
    {
        public string id;
        public string from_user_id;
        public string to_user_id;
        public string kind;
        public string status;
        public string venue_id;
        public string target_stage;
        public string from_username;
        public string to_username;
    }

    [Serializable]
    public sealed class RelationshipDto
    {
        public string id;
        public string stage;
        public int affinity_points;
        public string couple_title;
        public string pending_stage_proposal;
        public string proposal_by_id;
        public string partner_id;
        public string partner_username;
        public string partner_presence;
    }

    [Serializable]
    public sealed class ConversationDto
    {
        public string id;
        public bool is_unlocked;
        public string last_message_preview;
        public string partner_id;
        public string partner_username;
        public string partner_presence;
        public string relationship_stage;
    }

    [Serializable]
    public sealed class ChatMessageDto
    {
        public string id;
        public string conversation_id;
        public string sender_id;
        public string body;
        public string kind;
        public string moderation_status;
        public string created_at;
    }

    [Serializable]
    public sealed class ApartmentDto
    {
        public string id;
        public string apartment_item_id;
        public string interior_theme;
        public string custom_name;
        public bool allow_partner_access;
    }

    [Serializable]
    public sealed class FurniturePlacementDto
    {
        public string id;
        public string furniture_item_id;
        public float pos_x;
        public float pos_y;
        public float pos_z;
        public float rot_y;
        public string color_hex;
    }

    public interface IInteractable
    {
        string InteractionPrompt { get; }
        Transform InteractionAnchor { get; }
        bool CanInteract(GameObject actor);
        void Interact(GameObject actor);
    }
}
