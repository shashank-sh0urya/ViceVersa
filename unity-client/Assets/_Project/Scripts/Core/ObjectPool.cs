using System;
using System.Collections.Generic;
using UnityEngine;

namespace Viceverse.Core
{
    public interface IPoolable
    {
        void OnSpawnedFromPool();
        void OnReturnedToPool();
    }

    public sealed class ObjectPool<T> where T : Component
    {
        private readonly T _prefab;
        private readonly Transform _parent;
        private readonly Stack<T> _available;
        private readonly int _maxSize;

        public int AvailableCount => _available.Count;

        public ObjectPool(T prefab, int prewarmCount, int maxSize = 64, Transform parent = null)
        {
            _prefab = prefab ?? throw new ArgumentNullException(nameof(prefab));
            _parent = parent;
            _maxSize = Math.Max(prewarmCount, maxSize);
            _available = new Stack<T>(_maxSize);

            for (int i = 0; i < prewarmCount; i++)
            {
                var inst = CreateNewInstance();
                inst.gameObject.SetActive(false);
                _available.Push(inst);
            }
        }

        public T Get(Vector3 position, Quaternion rotation)
        {
            T item = _available.Count > 0 ? _available.Pop() : CreateNewInstance();
            Transform tr = item.transform;
            tr.SetPositionAndRotation(position, rotation);
            item.gameObject.SetActive(true);

            if (item is IPoolable poolable)
            {
                poolable.OnSpawnedFromPool();
            }
            return item;
        }

        public void Release(T item)
        {
            if (item == null) return;

            if (item is IPoolable poolable)
            {
                poolable.OnReturnedToPool();
            }

            item.gameObject.SetActive(false);
            if (_parent != null)
            {
                item.transform.SetParent(_parent, false);
            }

            if (_available.Count < _maxSize)
            {
                _available.Push(item);
            }
            else
            {
                UnityEngine.Object.Destroy(item.gameObject);
            }
        }

        private T CreateNewInstance()
        {
            return UnityEngine.Object.Instantiate(_prefab, _parent);
        }
    }
}
