import { expect, test } from '@playwright/test';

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
  ).toBeDisabled();
  await expect(
    page.getByText('AI chưa được cấu hình trên bản này.'),
  ).toBeVisible();
  await expect(page.getByText('Chưa đánh giá', { exact: true })).toHaveCount(3);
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

test('requests media only after opt-in and stops tracks at the end of a real recording', async ({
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
});
