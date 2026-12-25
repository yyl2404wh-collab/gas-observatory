import { createApp } from 'vue';

import './style.css';
import App from './Shell.vue';
import { router, pinia } from './access';
createApp(App).use(pinia).use(router).mount('#app');
