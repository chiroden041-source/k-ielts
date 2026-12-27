import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeNextSoftTimeoutSec,
  computeSmartProgress,
  getStageLabelForPercent,
  HARD_TIMEOUT_SEC,
  shouldShowSoftTimeoutPrompt,
  SMART_PROGRESS_STAGES,
  SOFT_TIMEOUT_INTERVAL_SEC,
} from '../hooks/useSmartProgress';

test('computeSmartProgress increases monotonically and stays bounded between 4% and 94%', () => {
  for (const mode of ['create', 'resculpt', 'grade'] as const) {
    let prev = 0;
    for (const ms of [0, 500, 1500, 3000, 6000, 12000, 25000, 60000]) {
      const result = computeSmartProgress(ms, mode);
      assert.ok(result.percent >= 4, `${mode} at ${ms}ms should start >= 4%`);
      assert.ok(result.percent < 94, `${mode} at ${ms}ms should cap < 94% while waiting`);
      assert.ok(result.percent >= prev, `${mode} progress must be monotonic`);
      assert.ok(result.label.length > 0, `${mode} label must be non-empty`);
      prev = result.percent;
    }
  }
});

test('getStageLabelForPercent returns exact Vietnamese stage labels for create mode', () => {
  assert.equal(getStageLabelForPercent(10, 'create'), 'Đang đọc đề bài & quét ảnh gốc...');
  assert.equal(getStageLabelForPercent(35, 'create'), 'Đang tách giai đoạn, thông số & bố cục...');
  assert.equal(getStageLabelForPercent(65, 'create'), 'Đang nặn mô hình 3D & thiết lập chuyển động...');
  assert.equal(
    getStageLabelForPercent(88, 'create'),
    'Đang hoàn thiện từ vựng, synonyms & dàn ý Band 8.0...',
  );
  assert.equal(getStageLabelForPercent(100, 'create'), 'Hoàn tất!');
});

test('resculpt and grade modes map through all 3 stages cleanly', () => {
  assert.equal(SMART_PROGRESS_STAGES.resculpt.length, 3);
  assert.equal(getStageLabelForPercent(15, 'resculpt'), 'Soi lại ảnh gốc...');
  assert.equal(getStageLabelForPercent(50, 'resculpt'), 'Chỉnh sửa hình khối...');
  assert.equal(getStageLabelForPercent(85, 'resculpt'), 'Cập nhật cảnh 3D...');
  assert.equal(getStageLabelForPercent(100, 'resculpt'), 'Hoàn tất!');

  assert.equal(SMART_PROGRESS_STAGES.grade.length, 3);
  assert.equal(getStageLabelForPercent(10, 'grade'), 'Đọc bài viết...');
  assert.equal(getStageLabelForPercent(50, 'grade'), 'Đánh giá 4 tiêu chí...');
  assert.equal(getStageLabelForPercent(85, 'grade'), 'Viết bài mẫu nâng band...');
  assert.equal(getStageLabelForPercent(100, 'grade'), 'Hoàn tất!');
});

test('soft-timeout helpers schedule 60s -> 120s -> 180s milestones up to 300s ceiling and dismiss on finish', () => {
  assert.equal(SOFT_TIMEOUT_INTERVAL_SEC, 60);
  assert.equal(HARD_TIMEOUT_SEC, 300);

  assert.equal(computeNextSoftTimeoutSec(60), 120);
  assert.equal(computeNextSoftTimeoutSec(64), 120);
  assert.equal(computeNextSoftTimeoutSec(120), 180);

  assert.equal(shouldShowSoftTimeoutPrompt(true, false, 59, 60), false);
  assert.equal(shouldShowSoftTimeoutPrompt(true, false, 60, 60), true);
  assert.equal(shouldShowSoftTimeoutPrompt(true, false, 64, 120), false);
  assert.equal(shouldShowSoftTimeoutPrompt(true, false, 120, 120), true);
  // Auto-dismisses immediately once API succeeds and bar enters finishing state
  assert.equal(shouldShowSoftTimeoutPrompt(true, true, 64, 60), false);
  assert.equal(shouldShowSoftTimeoutPrompt(false, false, 64, 60), false);
});
