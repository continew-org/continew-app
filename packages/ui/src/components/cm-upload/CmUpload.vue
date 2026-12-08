<script setup lang="ts">
import type { UploadFile, UploadFileItem, UploadMethod } from '@wot-ui/x/components/wd-upload/types'
import { ref, watch } from 'vue'

defineOptions({ name: 'CmUpload' })

const props = withDefaults(defineProps<{
  /** 已上传文件 URL（单图模式为 string，多图模式为 string[]） */
  modelValue?: string | string[]
  /** 业务侧注入的上传执行函数（返回上传后的文件 URL，保持 UI 层无 core 依赖） */
  uploader: (filePath: string, onProgress?: (percent: number) => void) => Promise<string>
  /** 是否允许多选 */
  multiple?: boolean
  /** 最大上传数量 */
  limit?: number
  /** 是否禁用 */
  disabled?: boolean
}>(), {
  modelValue: '',
  multiple: false,
  limit: 1,
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]]
  'uploaded': [url: string]
  'error': [error: unknown]
}>()

function normalizeUrls(value: string | string[] | undefined): string[] {
  if (!value)
    return []
  return Array.isArray(value) ? value.filter(Boolean) : [value]
}

const fileList = ref<UploadFile[]>(
  normalizeUrls(props.modelValue).map(url => ({ url, status: 'success' })),
)

watch(
  () => props.modelValue,
  (next) => {
    const incoming = normalizeUrls(next)
    const current = fileList.value.filter(f => f.status === 'success').map(f => f.url)
    if (incoming.join('|') !== current.join('|')) {
      fileList.value = incoming.map(url => ({ url, status: 'success' }))
    }
  },
)

function emitCurrentUrls(list: UploadFile[]) {
  const urls = list.filter(item => item.status === 'success' && item.url).map(item => item.url)
  emit('update:modelValue', props.multiple ? urls : (urls[0] ?? ''))
}

const customUploadMethod: UploadMethod = (uploadFile: UploadFileItem, formData, options) => {
  void props.uploader(uploadFile.url, (percent) => {
    options.onProgress(
      { progress: percent, totalBytesSent: percent, totalBytesExpectedToSend: 100 } as Parameters<typeof options.onProgress>[0],
      uploadFile,
    )
  })
    .then((remoteUrl) => {
      uploadFile.url = remoteUrl
      uploadFile.status = 'success'
      options.onSuccess(
        { statusCode: 200, data: remoteUrl, errMsg: 'uploadFile:ok' } as Parameters<typeof options.onSuccess>[0],
        uploadFile,
        formData,
      )
      emit('uploaded', remoteUrl)
      emitCurrentUrls(fileList.value)
    })
    .catch((err) => {
      const errMsg = err instanceof Error ? err.message : '上传失败'
      options.onError(
        { errMsg } as Parameters<typeof options.onError>[0],
        uploadFile,
        formData,
      )
      emit('error', err)
    })
}

function onFileListUpdate(next: UploadFile[]) {
  fileList.value = next
  emitCurrentUrls(next)
}
</script>

<template>
  <wd-upload
    :file-list="fileList"
    :multiple="multiple"
    :limit="limit"
    :disabled="disabled"
    :upload-method="customUploadMethod"
    @update:file-list="onFileListUpdate"
  />
</template>
