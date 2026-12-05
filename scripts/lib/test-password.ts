// ダミーデータ専用のテスト用パスワード（docs/仕様_暗号化.md 6章）。
// 公開してよい値として明示している。本物のデータをこのパスワードで暗号化してはいけない
// （scripts/encrypt.ts が npm run encrypt 実行時にこの値を拒否する）。
export const TEST_PASSWORD = 'nijinana-dummy-2026'
