using System;
using TMPro;
using UnityEngine;
using UnityEngine.UI;
using Viceverse.Core;

namespace Viceverse.Player
{
    public sealed class InteractionSystem : MonoBehaviour
    {
        [Header("Scanner Settings")]
        [SerializeField] private float scanRadius = 3.2f;
        [SerializeField] private LayerMask interactableMask = ~0;
        [SerializeField] private float scanInterval = 0.15f;

        [Header("Prompt UI")]
        [SerializeField] private GameObject promptRoot;
        [SerializeField] private TMP_Text promptText;
        [SerializeField] private Button interactButton;

        private readonly Collider[] _hits = new Collider[16];
        private IInteractable _currentTarget;
        private float _nextScanTime;

        public IInteractable CurrentTarget => _currentTarget;
        public event Action<IInteractable> OnTargetFocused;

        private void OnEnable()
        {
            if (interactButton != null)
            {
                interactButton.onClick.AddListener(ExecuteCurrentInteraction);
            }
        }

        private void OnDisable()
        {
            if (interactButton != null)
            {
                interactButton.onClick.RemoveListener(ExecuteCurrentInteraction);
            }
        }

        private void Update()
        {
            if (Time.time < _nextScanTime) return;
            _nextScanTime = Time.time + scanInterval;
            ScanNearest();
        }

        private void ScanNearest()
        {
            int count = Physics.OverlapSphereNonAlloc(transform.position, scanRadius, _hits, interactableMask, QueryTriggerInteraction.Collide);
            IInteractable best = null;
            float bestDistSq = float.MaxValue;

            for (int i = 0; i < count; i++)
            {
                Collider col = _hits[i];
                if (col == null) continue;
                var interactable = col.GetComponentInParent<IInteractable>();
                if (interactable == null || !interactable.CanInteract(gameObject)) continue;

                Transform anchor = interactable.InteractionAnchor != null ? interactable.InteractionAnchor : col.transform;
                float dSq = (anchor.position - transform.position).sqrMagnitude;
                if (dSq < bestDistSq)
                {
                    bestDistSq = dSq;
                    best = interactable;
                }
            }

            if (best != _currentTarget)
            {
                _currentTarget = best;
                OnTargetFocused?.Invoke(_currentTarget);
                if (promptRoot != null) promptRoot.SetActive(_currentTarget != null);
                if (promptText != null && _currentTarget != null)
                {
                    promptText.text = _currentTarget.InteractionPrompt;
                }
            }
        }

        public void ExecuteCurrentInteraction()
        {
            if (_currentTarget != null && _currentTarget.CanInteract(gameObject))
            {
                _currentTarget.Interact(gameObject);
            }
        }
    }
}
