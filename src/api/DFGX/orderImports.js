import request from '@/utils/request'

const url = '/dfgx/order-imports'

export function uploadOrderWorkbook(file) {
  const data = new FormData()
  data.append('file', file)
  return request({ url, method: 'post', data, headers: { 'Content-Type': 'multipart/form-data' } })
}

export function listOrderWorkbooks(page, reviewed) {
  return request({ url, method: 'get', params: { page, reviewed } })
}

export function getOrderWorkbook(id, sheet) {
  return request({ url: `${url}/${id}/workbook`, method: 'get', params: { sheet } })
}

export function confirmOrderWorkbook(id, sheet, rows, validateOnly) {
  return request({ url: `${url}/${id}/confirm`, method: 'post', data: { sheet, rows, validateOnly } })
}

export function downloadOrderWorkbook(id) {
  return request({ url: `${url}/${id}/file`, method: 'get', responseType: 'blob' })
}
