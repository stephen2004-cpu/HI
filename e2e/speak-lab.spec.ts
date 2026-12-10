import { expect, test } from '@playwright/test';

test('keeps a resizable outline under the camera through preparation, presentation and retry', async ({
  page,
}, info) => {
  await page.route('**/api/speak-feedback', (route) =>
    route.fulfill({ json: { available: false } }),
  );
  await page.goto('/#Speak%20Lab');
  const outline = page.getByRole('region', { name: 'Ghi chú luyện nói' });
  await expect(
    page
      .locator('.speak-camera')
      .getByRole('region', { name: 'Ghi chú luyện nói' }),
  ).toBeVisible();
  const hook = outline.getByLabel('Hook', { exact: true });
  const point = outline.getByLabel('Ý 1', { exact: true });
  const example = outline.getByLabel('Ví dụ 1', { exact: true });
  await hook.fill('Bạn đã thử đổi cách luyện chưa?');
  await point.fill('Chuẩn bị trước khi tập.');
  await example.fill('Dành năm phút để khởi động.');
  await outline.getByRole('button', { name: 'Thu gọn ghi chú' }).click();
  await expect(hook).toBeHidden();
  await outline.getByRole('button', { name: 'Mở ghi chú' }).click();
  await expect(example).toHaveValue('Dành năm phút để khởi động.');

  const grip = outline.getByRole('separator', {
    name: 'Đổi chiều cao ghi chú',
  });
  await grip.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const size = Number(await grip.getAttribute('aria-valuenow'));
  const rect = (await grip.boundingBox())!;
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  if (info.project.name === 'mobile') {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + 72 }],
      });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    } finally {
      await session.detach();
    }
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 72, { steps: 6 });
    await page.mouse.up();
  }
  await expect(grip).toHaveAttribute('aria-valuenow', String(size + 72));
  await grip.press('ArrowUp');
  await expect(grip).toHaveAttribute('aria-valuenow', String(size + 48));
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(hook).toHaveValue('Bạn đã thử đổi cách luyện chưa?');
  await expect(point).toHaveValue('Chuẩn bị trước khi tập.');
  await page.getByRole('button', { name: 'Trình bày ngay' }).click();
  await hook.fill('Hook đã chỉnh khi đang trình bày.');
  await expect(example).toHaveValue('Dành năm phút để khởi động.');
  await page
    .getByRole('button', { name: 'Kết thúc phiên', exact: true })
    .click();
  await expect(page.getByLabel('Ghi chú buổi luyện')).toHaveValue('');
  await page.reload();
  await expect(hook).toHaveValue('Bạn đã thử đổi cách luyện chưa?');
  await page.getByRole('button', { name: 'Lịch sử', exact: true }).click();
  await page.getByRole('button', { name: 'Luyện lại', exact: true }).click();
  await expect(hook).toHaveValue('Hook đã chỉnh khi đang trình bày.');
  await expect(example).toHaveValue('Dành năm phút để khởi động.');
});

test('deduplicates pasted topics, runs both timers, saves notes and retries after reload', async ({
  page,
}) => {
  await page.route('**/api/speak-feedback', (route) =>
    route.fulfill({ json: { available: false } }),
  );
  await page.clock.install();
  await page.goto('/#Speak%20Lab');
  await expect(page.getByRole('heading', { name: 'Speak Lab' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveAccessibleName('Chuẩn bị 00:30');
  await expect(
    page.getByRole('heading', { name: 'Nhận xét từ AI' }),
  ).toHaveCount(0);
  const topicBank = page.getByRole('heading', { name: 'Ngân hàng chủ đề' });
  const topicTab = page.getByRole('button', {
    name: 'Kho chủ đề',
    exact: true,
  });
  await expect(topicBank).toHaveCount(0);
  await topicTab.click();
  await expect(topicBank).toBeVisible();
  const topics = page.getByLabel(
    'Dán hoặc nhập nhiều chủ đề, mỗi dòng một chủ đề.',
  );
  await topics.evaluate((field) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData(
      'text/plain',
      'Kỹ năng ghi nhớ\n  KỸ NĂNG GHI NHỚ  \nMột chủ đề khác',
    );
    field.dispatchEvent(
      new ClipboardEvent('paste', { bubbles: true, clipboardData }),
    );
  });
  await expect(page.getByText('Đã thêm 2 chủ đề.')).toBeVisible();
  await page
    .getByRole('button', { name: 'Cài đặt', exact: true })
    .last()
    .click();
  await page.getByLabel('Giây chuẩn bị').fill('2');
  await page.getByLabel('Giây trình bày').fill('5');
  await page.getByRole('button', { name: 'Lưu thời gian' }).click();
  await expect(page.getByText('Đã lưu thời gian luyện.')).toBeVisible();
  await page.getByRole('button', { name: 'Luyện tập', exact: true }).click();
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.locator('.speak-practice')).toHaveAttribute(
    'data-phase',
    'preparation',
  );
  await page.clock.runFor(2200);
  await expect(page.locator('.speak-practice')).toHaveAttribute(
    'data-phase',
    'presentation',
  );
  await page.clock.runFor(5500);
  await expect(page.getByRole('timer')).toHaveAccessibleName(
    'Đã kết thúc 00:00',
  );
  await page
    .getByLabel('Ghi chú buổi luyện')
    .fill('Nêu ví dụ trước khi kết luận.');
  await page.getByRole('button', { name: 'Lưu ghi chú' }).click();
  await expect(
    page.getByRole('button', { name: 'Nhận xét bằng AI' }),
  ).toHaveCount(0);
  await expect(
    page.getByText('AI chưa được cấu hình trên bản này.'),
  ).toHaveCount(0);
  await expect(page.getByText('Đã lưu buổi luyện và ghi chú.')).toBeVisible();
  const topic = await page.locator('.speak-current strong').innerText();
  await page.reload();
  await page.getByRole('button', { name: 'Lịch sử', exact: true }).click();
  await expect(page.getByText('Nêu ví dụ trước khi kết luận.')).toBeVisible();
  await page.getByRole('button', { name: 'Luyện lại', exact: true }).click();
  await expect(page.locator('.speak-current strong')).toHaveText(topic);
  await expect(topicBank).toHaveCount(0);
  await topicTab.click();
  await expect(
    page.getByText('Kỹ năng ghi nhớ', { exact: true }).first(),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('records with consent and deletes media in history while keeping the session and notes', async ({
  page,
}) => {
  await page.route('**/api/speak-feedback', (route) =>
    route.fulfill({ json: { available: false } }),
  );
  await page.addInitScript(() => {
    const report = { requests: 0, tracks: [] as MediaStreamTrack[] };
    Object.assign(window, { report });
    navigator.mediaDevices.getUserMedia = async () => {
      report.requests++;
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 160;
      canvas.getContext('2d')!.fillRect(0, 0, 240, 160);
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const output = audio.createMediaStreamDestination();
      oscillator.connect(output);
      oscillator.start();
      const stream = new MediaStream([
        ...canvas.captureStream(15).getTracks(),
        ...output.stream.getTracks(),
      ]);
      report.tracks = stream.getTracks();
      return stream;
    };
  });
  await page.goto('/#Speak%20Lab');
  const requests = () =>
    page.evaluate(
      () =>
        (window as unknown as { report: { requests: number } }).report.requests,
    );
  await expect(page.getByText('Camera và mic đang tắt')).toBeVisible();
  expect(await requests()).toBe(0);
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  expect(await requests()).toBe(0);
  await page.getByRole('button', { name: 'Bật camera và mic' }).click();
  await expect(page.getByLabel('Xem trước camera')).toBeVisible();
  expect(await requests()).toBe(1);
  await page.getByRole('button', { name: 'Trình bày ngay' }).click();
  await expect(page.getByText('● REC')).toBeVisible();
  await page.getByRole('button', { name: 'Dừng ghi hình và kết thúc' }).click();
  await expect(page.getByLabel('Bản ghi luyện tập')).toBeVisible();
  expect(
    await page.evaluate(() =>
      (
        window as unknown as { report: { tracks: MediaStreamTrack[] } }
      ).report.tracks.map((track) => track.readyState),
    ),
  ).toEqual(['ended', 'ended']);

  await page.getByLabel('Bản chép lời').fill('Phần trình bày đã lưu.');
  await page.getByLabel('Ghi chú buổi luyện').fill('Lần sau nói chậm hơn.');
  await page.getByRole('button', { name: 'Lưu ghi chú' }).click();
  await expect(page.getByText('Đã lưu buổi luyện và ghi chú.')).toBeVisible();
  const history = page.getByRole('button', { name: 'Lịch sử', exact: true });
  const removeVideo = page.getByRole('button', {
    name: 'Xóa video',
    exact: true,
  });
  await history.click();
  page.once('dialog', (dialog) => dialog.dismiss());
  await removeVideo.click();
  await expect(removeVideo).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await removeVideo.click();
  await expect(
    page.getByText('Đã xóa bản ghi khỏi thiết bị này.'),
  ).toBeVisible();
  await expect(page.getByText('Lần sau nói chậm hơn.')).toBeVisible();

  await page.reload();
  await history.click();
  await expect(removeVideo).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Xem buổi luyện', exact: true })
    .click();
  await expect(page.getByLabel('Bản ghi luyện tập')).toHaveCount(0);
  await expect(page.getByLabel('Bản chép lời')).toHaveValue(
    'Phần trình bày đã lưu.',
  );
  await expect(page.getByLabel('Ghi chú buổi luyện')).toHaveValue(
    'Lần sau nói chậm hơn.',
  );

  const storedMedia = await page.evaluate(async () => {
    const store = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('lbd-speak-lab');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = store
          .transaction('labs')
          .objectStore('labs')
          .get('guest');
        request.onsuccess = () =>
          resolve(
            request.result.history.map(
              (item: { video?: Blob; audio?: Blob }) => [
                Boolean(item.video),
                Boolean(item.audio),
              ],
            ),
          );
        request.onerror = () => reject(request.error);
      });
    } finally {
      store.close();
    }
  });
  expect(storedMedia).toEqual([[false, false]]);
});
