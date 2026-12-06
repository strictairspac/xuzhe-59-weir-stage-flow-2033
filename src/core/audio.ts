/** 课堂铃声：用 WebAudio 合成三声铃响，无需音频资源；失败时静默降级 */
let context: AudioContext | null = null

export function ringBell(times = 3): boolean {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return false
    if (!context) context = new Ctor()
    const ctx = context
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime + 0.02
    for (let strike = 0; strike < times; strike += 1) {
      const start = now + strike * 0.42
      // 基频 + 两个泛音，模拟金属铃
      const partials: Array<[number, number]> = [
        [1174.7, 0.0001],
        [1760.0, 0.28],
        [2349.3, 0.12],
      ]
      for (const [frequency, gainPeak] of partials) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = frequency
        const peak = gainPeak === 0.0001 ? 0.22 : gainPeak
        gain.gain.setValueAtTime(0.0001, start)
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.38)
        osc.connect(gain).connect(ctx.destination)
        osc.start(start)
        osc.stop(start + 0.42)
      }
    }
    return true
  } catch {
    return false
  }
}
