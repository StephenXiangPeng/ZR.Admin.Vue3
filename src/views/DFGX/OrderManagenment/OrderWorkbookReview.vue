<template>
  <el-button v-if="canReview" @click="openQueue">表格审核</el-button>

  <el-dialog v-model="queueVisible" title="客户上传表格" width="920px" destroy-on-close>
    <el-checkbox v-model="reviewed" @change="changeQueue">查看已审核</el-checkbox>
    <el-table :data="batches" v-loading="queueLoading">
      <el-table-column prop="fileName" label="文件名" min-width="230" show-overflow-tooltip />
      <el-table-column prop="customerName" label="归属客户" min-width="130" />
      <el-table-column prop="uploadedAt" label="上传时间" min-width="160" />
      <el-table-column v-if="reviewed" prop="importedCount" label="建单数" width="90" />
      <el-table-column label="操作" width="185">
        <template #default="{ row }">
          <el-button v-if="!row.reviewedAt" link type="primary" @click="openReview(row)">预览审核</el-button>
          <el-button link @click="download(row)">下载原表</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" :page-size="20" :total="total"
      layout="prev, pager, next, total" @current-change="loadQueue" />
  </el-dialog>

  <el-dialog v-model="reviewVisible" title="预览并匹配订单表格" width="min(1220px, 96vw)"
    :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" destroy-on-close>
    <div v-loading="loading">
      <div class="import-controls">
        <span>归属客户 {{ batch?.customerName }}</span>
        <el-select v-model="sheet" aria-label="工作表" style="width: 180px" :disabled="loading || busy"
          @change="loadSheet">
          <el-option v-for="(name, index) in sheets" :key="index" :value="index" :label="name" />
        </el-select>
        <label>表头行 <el-input-number v-model="header" :min="1" :max="maxLine" :disabled="busy"
          @change="resetMatches" /></label>
        <el-checkbox v-model="twoHeaders" :disabled="busy" @change="resetMatches">两行表头</el-checkbox>
        <label>数据起始行 <el-input-number v-model="start" :min="1" :max="maxLine" :disabled="busy"
          @change="clearRowEdits" /></label>
      </div>
      <el-collapse>
        <el-collapse-item title="原表前 8 行预览">
          <el-table :data="sourceRows.slice(0, 8)" max-height="290" border>
            <el-table-column type="index" label="行" width="55" fixed />
            <el-table-column v-for="column in availableColumns" :key="column.index" :label="column.letter"
              min-width="135" show-overflow-tooltip>
              <template #default="{ row }">{{ row[column.index] }}</template>
            </el-table-column>
          </el-table>
        </el-collapse-item>
      </el-collapse>

      <el-tabs v-model="tab">
        <el-tab-pane label="字段匹配" name="fields">
          <el-table :data="fields" max-height="440" row-key="key">
            <el-table-column label="系统字段" min-width="170">
              <template #default="{ row }">{{ row.label }}{{ row.required ? ' *' : '' }}</template>
            </el-table-column>
            <el-table-column label="原表来源列" min-width="230">
              <template #default="{ row }">
                <el-select v-model="mapping[row.key]" :multiple="pairedField(row.key)" :multiple-limit="2" clearable filterable placeholder="选择来源列" :disabled="busy"
                  @change="fieldChanged(row.key)">
                  <el-option v-for="column in availableColumns" :key="column.index" :value="column.index"
                    :label="column.caption" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="整列统一值" min-width="230">
              <template #default="{ row }">
                <el-select v-if="row.optionType" :model-value="selectValue(row, defaults[row.key])"
                  :multiple="multiple(row)" clearable filterable placeholder="可选"
                  :disabled="busy" @change="value => setDefault(row, value)">
                  <el-option v-for="option in optionsFor(row)" :key="option.optionValue"
                    :value="String(option.optionValue)" :label="option.optionName" />
                </el-select>
                <el-input v-else v-model="defaults[row.key]" clearable placeholder="可选"
                  :disabled="busy" @update:model-value="fieldChanged(row.key)" />
              </template>
            </el-table-column>
            <el-table-column label="匹配状态" width="130">
              <template #default="{ row }">
                <el-tag v-if="defaults[row.key] || hasColumn(row.key)" type="success">已指定</el-tag>
                <el-tag v-else-if="row.required" type="warning">待匹配</el-tag>
                <span v-else>未指定</span>
              </template>
            </el-table-column>
          </el-table>
          <el-checkbox v-if="unmappedColumns.length" v-model="acknowledged" :disabled="busy">
            已核对以下未映射列，原值保留在原表
          </el-checkbox>
          <div v-if="unmappedColumns.length" class="import-muted">{{ unmappedColumns.map(column => column.caption).join('、') }}</div>
        </el-tab-pane>

        <el-tab-pane :label="'待确认 (' + issues.length + ')'" name="issues">
          <el-table :data="issues" max-height="440" empty-text="没有待匹配项">
            <el-table-column label="Excel 行" min-width="100">
              <template #default="{ row }">{{ row.lines.slice(0, 8).join('、') }}{{ row.lines.length > 8 ? '…' : '' }}</template>
            </el-table-column>
            <el-table-column prop="field.label" label="系统字段" min-width="125" />
            <el-table-column prop="raw" label="原值" min-width="135" show-overflow-tooltip />
            <el-table-column prop="message" label="待确认原因" min-width="190" />
            <el-table-column label="手动匹配" min-width="210">
              <template #default="{ row }">
                <el-select v-if="row.field.optionType" placeholder="选择系统选项" filterable
                  :multiple="multiple(row.field)" :model-value="selectValue(row.field, issueSelections[row.id])"
                  :disabled="busy" @change="value => issueSelections[row.id] = serialize(value)">
                  <el-option v-for="option in optionsFor(row.field)" :key="option.optionValue"
                    :value="String(option.optionValue)" :label="option.optionName" />
                </el-select>
                <el-input v-else v-model="issueSelections[row.id]" placeholder="输入正确值" :disabled="busy" />
              </template>
            </el-table-column>
            <el-table-column width="144">
              <template #default="{ row }">
                <el-button link type="primary" :disabled="busy || !issueSelections[row.id]"
                  @click="applyIssue(row, issueSelections[row.id])">应用</el-button>
                <el-button v-if="!row.field.required" link :disabled="busy" @click="applyIssue(row, '')">留空</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane :label="'订单预览 (' + preview.length + ')'" name="rows">
          <el-table :data="preview" max-height="440" row-key="line">
            <el-table-column label="建单" width="65">
              <template #default="{ row }">
                <el-checkbox :model-value="!excluded[row.line]" :disabled="busy" :aria-label="'导入 Excel 第 ' + row.line + ' 行'"
                  @change="value => toggleRow(row.line, value)" />
              </template>
            </el-table-column>
            <el-table-column prop="line" label="Excel 行" width="90" />
            <el-table-column prop="values.Order_no" label="订单号" min-width="145" show-overflow-tooltip />
            <el-table-column v-for="key in summaryKeys" :key="key" :label="fieldByKey[key]?.label" min-width="95">
              <template #default="{ row }">{{ row.rawOptions[key] ?? display(fieldByKey[key], row.values[key]) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="80" fixed="right">
              <template #default="{ row }">
                <el-button :disabled="busy" link type="primary" @click="editRow(row)">查看 / 编辑</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </div>
    <template #footer>
      <div v-if="precheckBlocker" class="import-blocker" role="status">{{ precheckBlocker }}</div>
      <span class="import-muted">选中 {{ selected.length }} / {{ preview.length }} 行</span>
      <el-button :disabled="!ready || busy" @click="validate">预检</el-button>
      <el-button type="primary" :loading="busy" :disabled="!ready || !validated" @click="commit">
        生成待审核订单
      </el-button>
    </template>
  </el-dialog>

  <el-dialog v-model="rowVisible" :title="'编辑 Excel 第 ' + currentLine + ' 行'" width="850px" append-to-body>
    <el-table :data="fields" max-height="500">
      <el-table-column prop="label" label="系统字段" min-width="160" />
      <el-table-column label="原值" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ rawValue(currentLine, row.key) }}</template>
      </el-table-column>
      <el-table-column label="订单值" min-width="230">
        <template #default="{ row }">
          <el-select v-if="row.optionType" :placeholder="draftOriginals[row.key] || '请选择'" :model-value="selectValue(row, rowDraft[row.key])"
            :multiple="multiple(row)" clearable filterable @change="value => rowDraft[row.key] = serialize(value)">
            <el-option v-for="option in optionsFor(row)" :key="option.optionValue"
              :value="String(option.optionValue)" :label="option.optionName" />
          </el-select>
          <el-input v-else v-model="rowDraft[row.key]" clearable />
        </template>
      </el-table-column>
    </el-table>
    <template #footer><el-button type="primary" @click="saveRow">应用到本行</el-button></template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { saveAs } from 'file-saver'
import useUserStore from '@/store/modules/user'
import auth from '@/plugins/auth'
import { listOrderWorkbooks, getOrderWorkbook, confirmOrderWorkbook, downloadOrderWorkbook } from '@/api/DFGX/orderImports'

const emit = defineEmits(['imported'])
const user = useUserStore()
const canReview = computed(() => Number(user.userInfo?.userId) === 1 || auth.hasRole('admin') ||
  auth.hasPermi('dfgx:order-import:review'))

const queueVisible = ref(false)
const queueLoading = ref(false)
const reviewed = ref(false)
const page = ref(1)
const total = ref(0)
const batches = ref([])
const reviewVisible = ref(false)
const loading = ref(false)
const busy = ref(false)
const batch = ref(null)
const sheets = ref([])
const sheet = ref(0)
const fields = ref([])
const options = ref([])
const sourceRows = ref([])
const header = ref(1)
const twoHeaders = ref(false)
const start = ref(2)
const mapping = ref({})
const defaults = ref({})
const overrides = ref({})
const excluded = ref({})
const issueSelections = ref({})
const serverIssues = ref([])
const acknowledged = ref(false)
const validated = ref(false)
const tab = ref('fields')
const rowVisible = ref(false)
const rowDraft = ref({})
const draftOriginals = ref({})
const currentLine = ref(0)
const summaryKeys = ['Size_a', 'Color', 'Refractive_index', 'Material', 'Design_name', 'Channel', 'Coating', 'Right_eye_sph', 'Left_eye_sph', 'Right_eye_quantity', 'Left_eye_quantity']

const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase()
const headerKey = value => normalize(value).replace(/[\s_./()-]+/g, '')
const fieldByKey = computed(() => Object.fromEntries(fields.value.map(field => [field.key, field])))
const maxLine = computed(() => Math.max(1, sourceRows.value.length))
const columnLetter = index => {
  const suffix = String.fromCharCode(65 + index % 26)
  return index < 26 ? suffix : columnLetter(Math.floor(index / 26) - 1) + suffix
}
const pairedField = key => key === 'Size_a' || key === 'Color'
const sourceIndexes = key => [mapping.value[key]].flat().filter(index => Number.isInteger(index) && index >= 0)
const hasColumn = key => sourceIndexes(key).length > 0
const multiple = field => [3, 12].includes(field.optionType)
const serialize = value => Array.isArray(value) ? value.join(',') : (value ?? '')
const selectValue = (field, value) => multiple(field) ? (value ? String(value).split(',') : []) : (value ?? '')
const optionsFor = field => options.value.filter(option => option.optionType === field.optionType)
function rawValue(line, key) {
  const row = sourceRows.value[line - 1]
  return sourceIndexes(key).map(index => row?.[index]?.trim()).filter(Boolean).join('-')
}

function columnsAt(line, doubleHeader) {
  const first = sourceRows.value[line - 1] ?? []
  const second = doubleHeader ? sourceRows.value[line] ?? [] : []
  let group = ''
  return first.map((text, index) => {
    if (text) group = text
    const name = second[index] ? [text || group, second[index]].filter(Boolean).join(' / ') : text
    const letter = columnLetter(index)
    return { index, name, letter, caption: name ? letter + ' · ' + name : letter }
  })
}
const availableColumns = computed(() => columnsAt(header.value, twoHeaders.value))
const mappedIndexes = computed(() => new Set(Object.values(mapping.value).flat()))
const unmappedColumns = computed(() => availableColumns.value.filter(column => {
  if (mappedIndexes.value.has(column.index)) return false
  return sourceRows.value.slice(start.value - 1).some(row => row[column.index]?.trim())
}))

function guessColumns(columns) {
  const found = {}
  for (const field of fields.value) {
    const names = new Set(field.aliases.map(headerKey))
    let matches = columns.filter(column => names.has(headerKey(column.name)))
    if (field.key === 'Material') {
      const preferred = matches.filter(column => headerKey(column.name) !== 'lensmaterial')
      if (preferred.length) matches = preferred
    }
    if (!matches.length && field.key === 'Channel') {
      matches = columns.filter(column => headerKey(column.name) === 'lenstype')
    }
    if (!matches.length && field.quantity) {
      matches = columns.filter(column => ['quatity', 'quantity'].includes(headerKey(column.name)))
    }
    if (pairedField(field.key)) {
      const headers = field.key === 'Size_a' ? ['a', 'dbl'] : ['color1', 'color2']
      const pair = headers.map(name => columns.filter(column => headerKey(column.name) === name))
      if (pair.every(group => group.length === 1)) {
        found[field.key] = pair.map(group => group[0].index)
      } else if (matches.length === 1) {
        found[field.key] = [matches[0].index]
      }
    } else if (matches.length === 1) {
      found[field.key] = matches[0].index
    }
  }
  return found
}

function matchOption(field, raw) {
  if (!raw) return ''
  const candidates = optionsFor(field)
  const parts = multiple(field) ? raw.split(/[,，;]/).map(part => part.trim()) : [raw]
  const values = []
  for (const part of parts) {
    const matches = candidates.filter(option => normalize(option.optionName) === normalize(part))
    if (matches.length !== 1) return ''
    values.push(matches[0].optionValue)
  }
  return [...new Set(values)].join(',')
}

function display(field, value) {
  if (!value || !field?.optionType) return value
  return String(value).split(',').map(id =>
    optionsFor(field).find(option => String(option.optionValue) === id)?.optionName ?? id).join(', ')
}

const preview = computed(() => {
  if (start.value <= header.value + Number(twoHeaders.value)) return []
  return sourceRows.value.slice(start.value - 1).flatMap((raw, offset) => {
    if (!raw.some(value => value.trim())) return []
    const line = start.value + offset
    const values = {}
    const problems = []
    const rawOptions = {}
    for (const field of fields.value) {
      let raw = rawValue(line, field.key).trim()
      if (field.key === 'Channel' && raw && headerKey(availableColumns.value[mapping.value.Channel]?.name) === 'lenstype') {
        const height = raw.match(/FH\s*(\d+)/i)
        raw = height ? 'FH' + height[1] : '0'
      }
      const assigned = overrides.value[line]?.[field.key] ?? (defaults.value[field.key] || undefined)
      const value = assigned ?? (field.optionType ? matchOption(field, raw) : raw)
      values[field.key] = value ?? ''
      if (!value && field.optionType && raw && assigned === undefined) {
        rawOptions[field.key] = raw
      } else if (!value && field.required) {
        problems.push({ field, raw, message: raw ? '原值未匹配到系统选项' : '缺少必填值' })
      }
    }
    return [{ line, values, rawOptions, problems }]
  })
})

const selected = computed(() => preview.value.filter(row => !excluded.value[row.line]))
const issues = computed(() => {
  const groups = new Map()
  const add = (line, field, raw, message, group) => {
    const id = JSON.stringify([field.key, raw, message, group ? null : line])
    if (!groups.has(id)) groups.set(id, { id, field, raw, message, lines: [] })
    groups.get(id).lines.push(line)
  }
  for (const row of selected.value)
    for (const problem of row.problems) add(row.line, problem.field, problem.raw, problem.message, true)
  for (const issue of serverIssues.value) {
    const field = fieldByKey.value[issue.field]
    if (field && !excluded.value[issue.line])
      add(issue.line, field, rawValue(issue.line, issue.field), issue.message, false)
  }
  return [...groups.values()]
})
const precheckBlocker = computed(() => {
  if (loading.value) return '正在读取表格，请稍候'
  if (!selected.value.length) return '请在「订单预览」勾选至少一行，并核对数据起始行'
  if (issues.value.length) return '请先处理「待确认」中的项目'
  if (unmappedColumns.value.length && !acknowledged.value) {
    return '请到「字段匹配」底部核对未映射列，并勾选「已核对以下未映射列」'
  }
  return ''
})
const ready = computed(() => !precheckBlocker.value)

watch([mapping, defaults, overrides, excluded, start, acknowledged], () => {
  validated.value = false
  serverIssues.value = []
}, { deep: true, flush: 'sync' })

async function openQueue() {
  queueVisible.value = true
  await loadQueue()
}

async function loadQueue() {
  queueLoading.value = true
  try {
    const result = await listOrderWorkbooks(page.value, reviewed.value)
    if (result.code !== 200) return ElMessage.error(result.msg || '无法加载上传列表')
    batches.value = result.data.items
    total.value = result.data.total
  } catch {
    // The request client displays the server error.
  } finally {
    queueLoading.value = false
  }
}

function changeQueue() {
  page.value = 1
  loadQueue()
}

async function download(row) {
  try {
    const { data } = await downloadOrderWorkbook(row.id)
    if (data instanceof Blob && !data.type.includes('application/json')) saveAs(data, row.fileName)
    else ElMessage.error('无法下载原表')
  } catch {
    // The request client displays the server error.
  }
}

async function openReview(row) {
  if (loading.value) return
  batch.value = row
  loading.value = true
  sourceRows.value = []
  fields.value = []
  options.value = []
  sheets.value = []
  reviewVisible.value = true
  try {
    const response = await getOrderWorkbook(row.id)
    if (response.code !== 200) throw new Error(response.msg)
    sheets.value = response.data.sheets
    fields.value = response.data.fields
    options.value = response.data.options
    sheet.value = 0
    await loadSheet()
  } catch {
    reviewVisible.value = false
  } finally {
    loading.value = false
  }
}

async function loadSheet() {
  loading.value = true
  sourceRows.value = []
  defaults.value = {}
  try {
    const response = await getOrderWorkbook(batch.value.id, sheet.value)
    if (response.code !== 200) return ElMessage.error(response.msg || '无法读取工作表')
    sourceRows.value = response.data.rows
    let best = { line: 1, double: false, score: -1 }
    for (let line = 1; line <= Math.min(10, sourceRows.value.length); line++) {
      for (const double of [false, true]) {
        const score = Object.keys(guessColumns(columnsAt(line, double))).length
        if (score > best.score) best = { line, double, score }
      }
    }
    header.value = best.line
    twoHeaders.value = best.double
    start.value = best.line + 1 + Number(best.double)
    const candidate = sourceRows.value[start.value - 1] ?? []
    // The supplied workbook has a mapping annotation row between headings and data.
    if (candidate.filter(value => value === '/').length >= 5 &&
        candidate.some(value => /^(OD\/Right Eye|OS\/Left Eye)-/i.test(value))) start.value++
    resetMatches()
    tab.value = 'fields'
  } catch {
    // The request client displays the server error.
  } finally {
    loading.value = false
  }
}

function resetMatches() {
  mapping.value = guessColumns(availableColumns.value)
  start.value = Math.max(start.value || 1, header.value + Number(twoHeaders.value) + 1)
  clearRowEdits()
}

function clearRowEdits() {
  overrides.value = {}
  excluded.value = {}
  issueSelections.value = {}
  acknowledged.value = false
}

function fieldChanged(key) {
  for (const row of Object.values(overrides.value)) delete row[key]
  issueSelections.value = {}
  acknowledged.value = false
}

function setDefault(field, value) {
  defaults.value[field.key] = serialize(value)
  fieldChanged(field.key)
}

function applyIssue(issue, value) {
  for (const line of issue.lines) {
    overrides.value[line] ??= {}
    overrides.value[line][issue.field.key] = value
  }
  delete issueSelections.value[issue.id]
}

function toggleRow(line, included) {
  excluded.value[line] = !included
}

function editRow(row) {
  currentLine.value = row.line
  rowDraft.value = { ...row.values }
  draftOriginals.value = row.rawOptions
  rowVisible.value = true
}

function saveRow() {
  const previous = preview.value.find(row => row.line === currentLine.value)?.values ?? {}
  const changed = Object.entries(rowDraft.value).filter(([key, value]) => value !== previous[key])
  overrides.value[currentLine.value] = { ...overrides.value[currentLine.value], ...Object.fromEntries(changed) }
  rowVisible.value = false
}

async function submit(validateOnly) {
  if (!ready.value || busy.value) return
  busy.value = true
  try {
    const rows = selected.value.map(({ line, values, rawOptions }) => ({ line, values, rawOptions }))
    const result = await confirmOrderWorkbook(batch.value.id, sheet.value, rows, validateOnly)
    if (result.code !== 200) return ElMessage.error(result.msg || '订单处理失败')
    serverIssues.value = result.data.errors ?? []
    if (serverIssues.value.length) {
      validated.value = false
      tab.value = 'issues'
      return
    }
    if (validateOnly) {
      validated.value = true
      ElMessage.success('预检通过，可以生成待审核订单')
      return
    }
    ElMessage.success('已生成 ' + result.data.importedCount + ' 张待审核订单')
    reviewVisible.value = false
    emit('imported')
    await loadQueue()
  } catch {
    // The request client displays the server error.
  } finally {
    busy.value = false
  }
}

const validate = () => submit(true)
async function commit() {
  if (!validated.value || busy.value) return
  try {
    const unpriced = selected.value.filter(row => Object.keys(row.rawOptions).some(key =>
      [2, 3, 4, 5, 13, 14, 18].includes(fieldByKey.value[key].optionType)))
    const warning = unpriced.length ? 'Excel 第 ' + unpriced.slice(0, 10).map(row => row.line).join('、') +
      ' 行等共 ' + unpriced.length + ' 张订单存在未匹配的计价项，将保留原文，仅累计已匹配项的价格。' : ''
    await ElMessageBox.confirm(warning + '将生成 ' + selected.value.length + ' 张待审核订单，确认提交？', '生成订单', {
      confirmButtonText: '确认生成', cancelButtonText: '返回核对', type: 'warning'
    })
  } catch {
    return
  }
  if (validated.value) await submit(false)
}
</script>

<style scoped>
.import-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 12px; }
.import-blocker { color: var(--el-color-warning-dark-2); margin-bottom: 8px; }
.import-muted { color: var(--el-text-color-secondary); font-size: 13px; margin: 0 12px 0 0; }
</style>
