<template>
  <el-button v-if="isAdministrator" @click="open">客户分配</el-button>
  <el-dialog v-model="visible" title="客户与业务员绑定" width="min(900px, 95vw)"
    :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
    <el-form inline @submit.prevent="save">
      <el-form-item label="客户">
        <el-select v-model="customerId" filterable remote clearable placeholder="搜索客户账号或姓名"
          :remote-method="searchCustomers" :loading="customers.loading" :disabled="saving" style="width: 220px">
          <el-option v-for="item in customers.items" :key="item.id" :value="item.id" :label="item.name" />
        </el-select>
      </el-form-item>
      <el-form-item label="业务员">
        <el-select v-model="salespersonId" filterable remote clearable placeholder="搜索有审核权限的账号"
          :remote-method="searchSalespeople" :loading="salespeople.loading" :disabled="saving" style="width: 220px">
          <el-option v-for="item in salespeople.items" :key="item.id" :value="item.id" :label="item.name" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit" :loading="saving"
          :disabled="!customerId || !salespersonId || customerId === salespersonId">保存绑定</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="bindings" row-key="customerId" empty-text="暂无绑定记录">
      <el-table-column prop="customerName" label="客户" min-width="150" />
      <el-table-column prop="salespersonName" label="业务员" min-width="150" />
      <el-table-column prop="updatedAt" label="更新时间" min-width="155" />
      <el-table-column label="操作" width="126">
        <template #default="{ row }">
          <el-button link type="primary" :disabled="saving" @click="edit(row)">改派</el-button>
          <el-button link type="danger" :disabled="saving" @click="remove(row)">解除绑定</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" :page-size="20" :total="total"
      layout="prev, pager, next, total" @current-change="load" />
  </el-dialog>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import useUserStore from '@/store/modules/user'
import { listCustomerSalesBindings, searchBindingAccounts, saveCustomerSalesBinding, removeCustomerSalesBinding } from '@/api/DFGX/customerSalesBindings'

const user = useUserStore()
const isAdministrator = computed(() => Number(user.userId) === 1 || user.roles?.includes('admin') ||
  user.permissions?.includes('*:*:*'))
const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const page = ref(1)
const total = ref(0)
const bindings = ref([])
const customers = reactive({ items: [], loading: false, search: 0 })
const salespeople = reactive({ items: [], loading: false, search: 0 })
const customerId = ref('')
const salespersonId = ref('')

async function load() {
  loading.value = true
  try {
    const result = await listCustomerSalesBindings(page.value)
    if (result.code !== 200) return ElMessage.error(result.msg || '无法获取绑定列表')
    if (!result.data.items.length && page.value > 1) {
      page.value--
      await load()
      return
    }
    bindings.value = result.data.items
    total.value = result.data.total
  } catch {
    // The request client displays the error.
  } finally {
    loading.value = false
  }
}

function open() {
  visible.value = true
  load()
}

async function searchAccount(target, keyword, salesperson) {
  const search = ++target.search
  target.loading = true
  try {
    const result = await searchBindingAccounts(keyword, salesperson)
    if (search === target.search && result.code === 200) target.items = result.data
  } catch {
    // The request client displays the error.
  } finally {
    if (search === target.search) target.loading = false
  }
}

const searchCustomers = keyword => searchAccount(customers, keyword, false)
const searchSalespeople = keyword => searchAccount(salespeople, keyword, true)

function edit(row) {
  customers.search++
  customers.loading = false
  customers.items = [{ id: row.customerId, name: row.customerName }]
  customerId.value = row.customerId
  salespersonId.value = ''
}

async function save() {
  if (saving.value || !customerId.value || !salespersonId.value || customerId.value === salespersonId.value) return
  if (!await confirm('保存后，该客户将由所选业务员负责审核。若已有负责人，本次将覆盖原绑定。', '确认客户分配')) return
  await update(() => saveCustomerSalesBinding(customerId.value, salespersonId.value), '绑定已保存')
}

async function remove(row) {
  if (!await confirm('解除后，该业务员将无法继续审核这个客户的表格。', '解除客户绑定')) return
  await update(() => removeCustomerSalesBinding(row.customerId, row.salespersonId), '绑定已解除')
}

async function confirm(message, title) {
  try {
    await ElMessageBox.confirm(message, title, { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' })
    return true
  } catch {
    return false
  }
}

async function update(action, message) {
  if (saving.value) return
  saving.value = true
  try {
    const result = await action()
    if (result.code !== 200) return ElMessage.error(result.msg || '保存失败')
    ElMessage.success(message)
    customerId.value = ''
    salespersonId.value = ''
    page.value = 1
    await load()
  } catch {
    // The request client displays the error.
  } finally {
    saving.value = false
  }
}
</script>
