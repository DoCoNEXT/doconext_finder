import { createApp } from 'vue'
// The shared look on the settings page too: the accent-coloured spinners, and
// the room beside the settings navigation's toggle (the mount element in the
// template carries both classes).
import '@doconext/nc-ui/styles'
import { configure } from '@doconext/nc-ui'
import { createPinia } from 'pinia'
// Settings are saved from this page too, and a failed save raises a toast;
// see main.ts for why the toast styles need importing.
import '@nextcloud/dialogs/style.css'
import PersonalSettings from './views/PersonalSettings.vue'
import { APP_ID } from './constants'
import { useI18n } from './composables/useI18n'

// The click choices are the package's words; without this they stay English.
configure({ appId: APP_ID, t: useI18n().t })

createApp(PersonalSettings).use(createPinia()).mount('#doconext_finder-personal-settings')
