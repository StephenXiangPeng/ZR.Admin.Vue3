<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryRef" :inline="true" v-show="showSearch">
      <el-form-item :label="$t('m.parentMenu')" prop="parentId">
        <el-cascader
          class="w100"
          :options="menuQueryOptions"
          :props="{ checkStrictly: true, value: 'menuId', label: 'menuName', emitPath: false }"
          placeholder="请选择上级菜单"
          clearable
          v-model="queryParams.parentId">
          <template #default="{ node, data }">
            <span>{{ data.menuName }}</span>
            <span v-if="!node.isLeaf"> ({{ data.children.length }}) </span>
          </template>
        </el-cascader>
      </el-form-item>
      <el-form-item :label="$t('m.menuName')" prop="menuName">
        <el-input v-model="queryParams.menuName" placeholder="请输入菜单名称" clearable @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item :label="$t('m.menuState')" prop="status">
        <el-select v-model="queryParams.status" placeholder="菜单状态" clearable>
          <el-option v-for="dict in options.sys_normal_disable" :key="dict.dictValue" :label="dict.dictLabel" :value="dict.dictValue" />
        </el-select>
      </el-form-item>
      <el-form-item :label="$t('m.isShow')" prop="visible">
        <el-select v-model="queryParams.visible" placeholder="显示状态" clearable>
          <el-option v-for="dict in options.sys_show_hide" :key="dict.dictValue" :label="dict.dictLabel" :value="dict.dictValue" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">{{ $t('btn.search') }}</el-button>
        <el-button icon="Refresh" @click="resetQuery">{{ $t('btn.reset') }}</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['system:menu:add']">{{ $t('btn.add') }}</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="info" plain icon="Sort" @click="toggleExpandAll">{{ $t('btn.expand') }}/{{ $t('btn.collapse') }}</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" :columns="columns"></right-toolbar>
    </el-row>

    <el-table
      :key="isExpandAll"
      v-loading="loading"
      :max-height="tableHeight"
      :data="menuList"
      :default-expand-all="isExpandAll"
      row-key="menuId"
      size="small"
      border
      show-overflow-tooltip>
      <el-table-column prop="menuName" :label="$t('m.menuName')" min-width="220"> </el-table-column>
      <el-table-column prop="menuId" :label="$t('m.menuid')" width="90"></el-table-column>
      <el-table-column prop="icon" :label="$t('m.icon')" align="center" width="80">
        <template #default="{ row }">
          <svg-icon :name="row.icon"></svg-icon>
        </template>
      </el-table-column>
      <el-table-column prop="menuType" :label="$t('m.menuType')" align="center" width="80">
        <template #default="scope">
          <el-tag :disable-transitions="true" type="danger" v-if="scope.row.menuType == 'M' && scope.row.isFrame == 1">{{ $t('m.link') }}</el-tag>
          <el-tag :disable-transitions="true" v-else-if="scope.row.menuType == 'C'">{{ $t('m.menu') }}</el-tag>
          <el-tag :disable-transitions="true" type="success" v-else-if="scope.row.menuType == 'M'">{{ $t('m.directory') }}</el-tag>
          <el-tag :disable-transitions="true" type="warning" v-else-if="scope.row.menuType == 'F'">{{ $t('m.button') }}</el-tag>
          <el-tag :disable-transitions="true" type="danger" v-else-if="scope.row.menuType == 'L'">{{ $t('m.link') }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="orderNum" :label="$t('m.sort')" width="110" sortable align="center" v-if="columns.showColumn('orderNum')">
        <template #default="scope">
          <el-input
            v-if="editIndex === scope.row.menuId"
            ref="sortInput"
            v-model="scope.row.orderNum"
            @blur="handleChangeSort(scope.row)" />
          <span v-else @click="editCurrRow(scope.row.menuId)">{{ scope.row.orderNum }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="perms" min-width="160" :label="$t('m.authorityID')"></el-table-column>
      <el-table-column prop="path" :label="$t('m.routePath')" v-if="columns.showColumn('path')"></el-table-column>
      <el-table-column prop="component" :label="$t('m.componentPath')"></el-table-column>
      <el-table-column prop="visible" :label="$t('m.isShow')" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="options.sys_show_hide" :value="scope.row.visible" />
        </template>
      </el-table-column>
      <el-table-column prop="status" :label="$t('m.menuState')" width="80" align="center">
        <template #default="scope">
          <dict-tag :options="options.sys_normal_disable" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column prop="query" :label="$t('m.route_query')" align="center" v-if="columns.showColumn('query')"> </el-table-column>
      <el-table-column :label="$t('common.addTime')" align="center" prop="createTime" v-if="columns.showColumn('createTime')">
        <template #default="scope">
          <span>{{ parseTime(scope.row.createTime) }}</span>
        </template>
      </el-table-column>
      <el-table-column :label="$t('btn.operate')" align="center" width="140">
        <template #default="scope">
          <el-button-group>
            <el-button text size="small" icon="Plus" @click="handleAdd(scope.row)" v-hasPermi="['system:menu:add']"></el-button>
            <el-button text size="small" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['system:menu:edit']"></el-button>
            <el-dropdown>
              <el-button size="small" text>
                {{ $t('btn.more') }}
                <el-icon class="el-icon--right">
                  <arrow-down />
                </el-icon>
              </el-button>

              <template #dropdown>
                <el-dropdown-menu>
                  <div v-hasPermi="['system:menu:remove']">
                    <el-dropdown-item>
                      <el-button icon="Delete" link @click="handleDelete(scope.row)">删除当前</el-button>
                    </el-dropdown-item>
                  </div>
                  <div v-hasPermi="['system:menu:remove']" class="mt10">
                    <el-dropdown-item>
                      <el-button icon="Delete" type="danger" link @click="handleDeleteAll(scope.row)"> 删除所有 </el-button>
                    </el-dropdown-item>
                  </div>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </el-button-group>
        </template>
      </el-table-column>
    </el-table>

    <menuForm ref="menuFormRef" :options="options" :menuOptions="menuOptions" @success="refreshMenu"></menuForm>
  </div>
</template>

<script setup name="sysmenu">
import { nextTick, shallowRef } from 'vue'
import { delMenu, listMenu, changeMenuSort as changeSort, delAllMenu } from '@/api/system/menu'

import menuForm from '@/views/components/form/menuForm.vue'
const { proxy } = getCurrentInstance()

var dictParams = [{ dictType: 'sys_show_hide' }, { dictType: 'sys_normal_disable' }]
const menuList = ref([])

const loading = ref(true)
const showSearch = ref(true)

const menuOptions = ref([])
const menuQueryOptions = ref([])
const isExpandAll = ref(false)

const state = reactive({
  form: {},
  queryParams: {
    menuName: undefined,
    visible: undefined,
    menuTypeIds: 'M,C,L',
    parentId: undefined
  },
  options: {
    sys_show_hide: [],
    sys_normal_disable: [],
    menuTypeOptions: [
      { dictLabel: proxy.$t('m.menu'), dictValue: 'C' },
      { dictLabel: proxy.$t('m.directory'), dictValue: 'M' },
      { dictLabel: proxy.$t('m.button'), dictValue: 'F' },
      { dictLabel: '按钮', dictValue: 'L' }
    ]
  }
})
const { queryParams, options } = toRefs(state)

proxy.getDicts(dictParams).then((response) => {
  response.data.forEach((element) => {
    state.options[element.dictType] = element.list
  })
})
// 列显隐信息
const columns = ref([
  { label: `路由地址`, visible: true, prop: 'path' },
  { label: `路由参数`, visible: false, prop: 'query' },
  { label: `添加时间`, visible: false, prop: 'createTime' },
  { label: `排序`, visible: true, prop: 'orderNum' }
])

const tableHeight = 'calc(100vh - 245px)'

/** 查询菜单列表 */
async function getList() {
  loading.value = true
  const hasQuery = queryParams.value.parentId != null || Boolean(queryParams.value.menuName)
  try {
    const response = await listMenu({ ...queryParams.value, menuTypeIds: hasQuery ? '' : 'M,C,F,L' })
    menuList.value = response.data ?? []
  } catch {
    // The request client displays errors.
  } finally {
    loading.value = false
  }
}
/** 查询菜单下拉树结构 */
function getTreeselect() {
  listMenu({ menuTypeIds: 'M,C,F,L' }).then((response) => {
    menuOptions.value = response.data
  })
}
getTreeselect()
/** 搜索按钮操作 */
function handleQuery() {
  getList()
}
/** 重置按钮操作 */
function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}
/** 新增按钮操作 */
function handleAdd(row) {
  proxy.$refs.menuFormRef.handleAdd(row)
}
/** 展开/折叠操作 */
function toggleExpandAll() {
  isExpandAll.value = !isExpandAll.value
}

/** 修改按钮操作 */
function handleUpdate(row) {
  proxy.$refs.menuFormRef.handleUpdate(row)
}

/** 删除按钮操作 */
function handleDelete(row) {
  proxy.$modal
    .confirm('是否确认删除名称为"' + row.menuName + '"的数据项?')
    .then(function () {
      return delMenu(row.menuId)
    })
    .then(() => {
      // getList()
      refreshMenu(row.parentId)
      proxy.$modal.msgSuccess('删除成功')
    })
}
/** 删除按钮操作 */
function handleDeleteAll(row) {
  proxy.$modal
    .confirm('是否确认删除名称为"' + row.menuName + '"的所有数据项?')
    .then(function () {
      return delAllMenu(row.menuId)
    })
    .then(() => {
      // getList()
      refreshMenu(row.parentId)
      proxy.$modal.msgSuccess('删除成功')
    })
}
// ******************自定义编辑 start **********************
const sortInput = shallowRef(null)
const editIndex = ref(-1)
// 显示编辑排序
async function editCurrRow(rowId) {
  editIndex.value = rowId
  await nextTick()
  sortInput.value?.focus()
}
// 保存排序
function handleChangeSort(info) {
  editIndex.value = -1
  proxy
    .$confirm('是否保存数据?')
    .then(function () {
      return changeSort({ value: info.orderNum, id: info.menuId })
    })
    .then(() => {
      handleQuery()
      refreshMenu(info.parentId)
      proxy.$modal.msgSuccess('修改成功')
    })
    .catch(() => {
      handleQuery()
    })
}
// ******************自定义编辑 end **********************
// 刷新懒加载后的数据
function refreshMenu(pid) {
  loading.value = true

  getList()

  getTreeselect()
}

listMenu({ menuTypeIds: 'M,C,L' }).then((response) => {
  menuQueryOptions.value = response.data
})

// 首次列表加载（只加载一层）
// getList(1)
handleQuery()
</script>
