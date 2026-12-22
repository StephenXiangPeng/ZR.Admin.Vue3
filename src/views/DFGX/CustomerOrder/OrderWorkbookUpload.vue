<template>
  <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx"
    :on-change="upload" :disabled="uploading">
    <el-button :loading="uploading">Upload Order Spreadsheet</el-button>
  </el-upload>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { uploadOrderWorkbook } from '@/api/DFGX/orderImports'

const uploading = ref(false)
async function upload(file, files) {
  files.splice(0)
  if (!file.raw || uploading.value) return
  if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
    ElMessage.error('Please select an .xlsx file up to 5 MB')
    return
  }
  uploading.value = true
  try {
    const response = await uploadOrderWorkbook(file.raw)
    if (response.code === 200) {
      const { importedCount = 0, needsReview } = response.data ?? {}
      if (importedCount) {
        ElMessage.success(`${importedCount} order(s) created. View them in Order List.` +
          (needsReview ? ' Remaining rows are awaiting review.' : ''))
      } else {
        ElMessage.info('Spreadsheet uploaded and awaiting review')
      }
    }
    else ElMessage.error(response.msg || 'Upload failed')
  } catch {
    // The request client displays the server error.
  } finally {
    uploading.value = false
  }
}
</script>
