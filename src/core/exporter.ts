import { buildExport, type WorkbenchState } from '../domain/bucket'

export function downloadJson(filename: string, payload: unknown) {
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function exportPracticeVoucher(state: WorkbenchState) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  downloadJson(`接水换桶练习凭证-${stamp}.json`, buildExport(state))
}
