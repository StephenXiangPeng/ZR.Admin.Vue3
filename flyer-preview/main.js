import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import '@/assets/styles/index.scss'
import '@/assets/styles/global.css'
import Home from '@/views/huirong/index/index.vue'
import request from '@/utils/request'
import useUserStore from '@/store/modules/user'
import * as icons from '@element-plus/icons-vue'
import Pagination from '@/components/Pagination/index.vue'
import DictTag from '@/components/DictTag/index.vue'
import RightToolbar from '@/components/RightToolbar/index.vue'
import ImagePreview from '@/components/ImagePreview/index.vue'
import { parseTime, resetForm, addDateRange, selectDictLabel } from '@/utils/ruoyi'

// Offline preview only: real page component and styles, no production requests or customer records.
request.defaults.adapter = async config => ({data:{code:200,data:[],result:[],total:0,msg:''},status:200,statusText:'OK',headers:{},config,request:{}})
const pinia=createPinia()
const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:Home}]})
const app=createApp({render:()=>h('div',{},[
  h('header',{style:'height:58px;padding:0 24px;background:#153657;color:white;display:flex;align-items:center;justify-content:space-between;font:600 19px sans-serif'},[h('span','进出口协同办公系统'),h('span',{style:'font:13px sans-serif;opacity:.85'},'源码界面预览 · 未连接业务数据')]),
  h('main',{style:'padding:14px;background:#f2f5fa'},[h(Home)])
])})
app.use(pinia).use(router).use(ElementPlus)
const user=useUserStore();user.userInfo={deptId:206,nickName:'演示用户',userId:0};user.roles=['sales'];user.permissions=[]
for(const [name,icon] of Object.entries(icons)) app.component(name,icon)
for(const [name,component] of Object.entries({Pagination,DictTag,RightToolbar,ImagePreview}))app.component(name,component)
Object.assign(app.config.globalProperties,{parseTime,resetForm,addDateRange,selectDictLabel,getDicts:async()=>({data:[]}),getConfigKey:async()=>({data:''}),download:()=>{},signalr:{on:()=>{},off:()=>{}}})
app.directive('hasPermi',{});app.directive('hasRole',{})
app.config.errorHandler=(error)=>console.error('Preview:',error)
app.mount('#app')
