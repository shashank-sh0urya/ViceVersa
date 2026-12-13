using System.Collections;
using UnityEngine;
using UnityEngine.Audio;

namespace Viceverse.Core
{
    public sealed class AudioManager : MonoBehaviour
    {
        public static AudioManager Instance { get; private set; }

        [Header("Mixer & Sources")]
        [SerializeField] private AudioMixer masterMixer;
        [SerializeField] private AudioSource musicPrimary;
        [SerializeField] private AudioSource musicSecondary;
        [SerializeField] private AudioSource sfxPrefab;
        [SerializeField] private int sfxPoolSize = 12;

        private ObjectPool<AudioSource> _sfxPool;
        private bool _usingPrimary = true;
        private Coroutine _crossfadeRoutine;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);

            if (sfxPrefab != null)
            {
                _sfxPool = new ObjectPool<AudioSource>(sfxPrefab, sfxPoolSize, 24, transform);
            }
        }

        public void SetBusVolumeDb(string exposedParam, float normalized01)
        {
            if (masterMixer == null) return;
            float clamped = Mathf.Clamp(normalized01, 0.0001f, 1f);
            masterMixer.SetFloat(exposedParam, Mathf.Log10(clamped) * 20f);
        }

        public void CrossfadeDistrictMusic(AudioClip nextClip, float duration = 1.6f)
        {
            if (nextClip == null || musicPrimary == null || musicSecondary == null) return;
            AudioSource active = _usingPrimary ? musicPrimary : musicSecondary;
            if (active.clip == nextClip && active.isPlaying) return;

            if (_crossfadeRoutine != null) StopCoroutine(_crossfadeRoutine);
            _crossfadeRoutine = StartCoroutine(CrossfadeRoutine(nextClip, duration));
        }

        private IEnumerator CrossfadeRoutine(AudioClip nextClip, float duration)
        {
            AudioSource fadeOut = _usingPrimary ? musicPrimary : musicSecondary;
            AudioSource fadeIn = _usingPrimary ? musicSecondary : musicPrimary;
            _usingPrimary = !_usingPrimary;

            fadeIn.clip = nextClip;
            fadeIn.volume = 0f;
            fadeIn.loop = true;
            fadeIn.Play();

            float elapsed = 0f;
            float startVol = fadeOut.volume;
            while (elapsed < duration)
            {
                elapsed += Time.unscaledDeltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                fadeIn.volume = t;
                fadeOut.volume = Mathf.Lerp(startVol, 0f, t);
                yield return null;
            }

            fadeOut.Stop();
            fadeOut.volume = 0f;
            fadeIn.volume = 1f;
        }

        public void PlaySfxOneShot(AudioClip clip, Vector3 worldPos, float volume = 1f, float spatialBlend = 0.85f)
        {
            if (clip == null || _sfxPool == null) return;
            AudioSource src = _sfxPool.Get(worldPos, Quaternion.identity);
            src.clip = clip;
            src.volume = volume;
            src.spatialBlend = spatialBlend;
            src.Play();
            StartCoroutine(ReturnAudioAfterPlay(src, clip.length + 0.08f));
        }

        private IEnumerator ReturnAudioAfterPlay(AudioSource src, float delay)
        {
            yield return new WaitForSeconds(delay);
            if (src != null)
            {
                _sfxPool.Release(src);
            }
        }
    }
}
