using UnityEngine;

namespace Viceverse.Player
{
    public sealed class CharacterAnimationController : MonoBehaviour
    {
        [SerializeField] private Animator animator;
        [SerializeField] private float speedDampTime = 0.1f;

        private static readonly int SpeedParam = Animator.StringToHash("Speed");
        private static readonly int GroundedParam = Animator.StringToHash("IsGrounded");
        private static readonly int DrivingParam = Animator.StringToHash("IsDriving");
        private static readonly int JumpTrigger = Animator.StringToHash("Jump");
        private static readonly int EmoteIdParam = Animator.StringToHash("EmoteId");

        public void UpdateLocomotion(float normalizedSpeed01, bool isGrounded)
        {
            if (animator == null) return;
            animator.SetFloat(SpeedParam, normalizedSpeed01, speedDampTime, Time.deltaTime);
            animator.SetBool(GroundedParam, isGrounded);
        }

        public void SetDrivingState(bool isDriving)
        {
            if (animator == null) return;
            animator.SetBool(DrivingParam, isDriving);
        }

        public void TriggerJump()
        {
            if (animator == null) return;
            animator.SetTrigger(JumpTrigger);
        }

        public void TriggerEmote(int emoteIndex)
        {
            if (animator == null) return;
            animator.SetInteger(EmoteIdParam, emoteIndex);
        }
    }
}
