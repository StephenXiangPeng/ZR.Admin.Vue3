import request from '@/utils/request'

const url = '/dfgx/customer-sales-bindings'

export function listCustomerSalesBindings(page) {
  return request({ url, method: 'get', params: { page } })
}

export function searchBindingAccounts(keyword, salesperson) {
  return request({ url: url + '/accounts', method: 'get', params: { keyword, salesperson } })
}

export function saveCustomerSalesBinding(customerId, salespersonId) {
  return request({ url, method: 'put', data: { customerId, salespersonId } })
}

export function removeCustomerSalesBinding(customerId, salespersonId) {
  return request({ url: url + '/' + customerId + '/' + salespersonId, method: 'delete' })
}
