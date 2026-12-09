// Run on the old LBD Focus page while the Life Map you want is visible.
(async () => {
  const auth = JSON.parse(localStorage.getItem('lbd-supabase-auth') || 'null');
  const owner = auth?.user?.id || 'guest';
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('lbd-life-map');
    request.onupgradeneeded = () => request.transaction.abort();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(Error('Không tìm thấy kho Life Map ở địa chỉ web này.'));
  });
  function read(store, key) {
    return new Promise((resolve, reject) => {
      const request = database.transaction(store).objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function imageData(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      let size = Math.min(
        1,
        1280 / Math.max(image.naturalWidth, image.naturalHeight),
      );
      for (let attempt = 0; attempt < 7; attempt++, size *= 0.7) {
        canvas.width = Math.max(1, Math.round(image.naturalWidth * size));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * size));
        canvas
          .getContext('2d')
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/webp', 0.8);
        if (data.length <= 90000) return data;
      }
      throw Error('Ảnh quá lớn để chuyển sang tài khoản.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  try {
    const savedTabs = await read('boards', [owner, 'tabs']);
    const root = await read('boards', owner);
    if (!savedTabs && !root)
      throw Error('Không thấy bản đồ đã lưu của phiên đang mở.');
    const tabs = savedTabs?.tabs || [{ id: 'life', title: 'Cuộc sống' }];
    const maps = [];
    for (const tab of tabs) {
      const key = tab.id === 'life' ? owner : JSON.stringify([owner, tab.id]);
      const saved = await read('boards', key);
      const board = saved?.board || saved;
      if (!board) {
        if (tab.id === 'life')
          maps.push({
            ...tab,
            revision: 'initial',
            board: { version: 1, nodes: [], links: [] },
          });
        else throw Error(`Không đọc được bản đồ ${tab.title}.`);
        continue;
      }
      const nodes = [];
      for (const node of board.nodes) {
        if (!node.image || node.syncedImage) nodes.push(node);
        else {
          const file = await read('images', [key, node.id]);
          if (!file) throw Error(`Không tìm thấy ảnh ${node.title}.`);
          nodes.push({ ...node, syncedImage: await imageData(file) });
        }
      }
      maps.push({
        ...tab,
        revision: crypto.randomUUID(),
        board: { ...board, nodes },
      });
    }
    const output = new Blob([JSON.stringify({ version: 1, maps })], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(output);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lbd-life-map-tu-preview-cu.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    database.close();
  }
})().catch((error) => window.alert(error.message));
