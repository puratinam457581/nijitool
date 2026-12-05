// コンソールでパスワードを入力させる（画面には表示しない。CLAUDE.md 4-3）
import readline from 'node:readline'

export function promptPassword(question: string): Promise<string> {
  const stdin = process.stdin

  if (!stdin.isTTY) {
    // パイプ入力などTTYでない場合は、伏せ字にできないのでそのまま読む（テスト・自動化向け）
    const rl = readline.createInterface({ input: stdin, output: process.stdout })
    return new Promise((resolve) => {
      rl.question(question, (answer) => {
        rl.close()
        resolve(answer)
      })
    })
  }

  return new Promise((resolve) => {
    process.stdout.write(question)
    let password = ''
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')

    const onData = (char: string) => {
      switch (char) {
        case '\n':
        case '\r':
        case '\u0004':
          stdin.setRawMode(false)
          stdin.pause()
          stdin.removeListener('data', onData)
          process.stdout.write('\n')
          resolve(password)
          break
        case '\u0003': // Ctrl+C
          process.stdout.write('\n')
          process.exit(130)
          break
        case '\u007f': // Backspace
        case '\b':
          if (password.length > 0) {
            password = password.slice(0, -1)
            process.stdout.write('\b \b')
          }
          break
        default:
          password += char
          process.stdout.write('*')
          break
      }
    }
    stdin.on('data', onData)
  })
}
