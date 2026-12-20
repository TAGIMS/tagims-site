// Load before the Hub on the production site only. Never forward URL parameters or fragments.
(()=>{
  'use strict';
  if(location.protocol!=='https:'||!['tagims.com','www.tagims.com'].includes(location.host)||
     !/^\/apps\/hubbahub(?:\/(?:index(?:\.html)?)?)?$/.test(location.pathname))return;
  // Pairing, note imports, recovery links and other deep links belong to the old origin.
  if(location.search||location.hash)return;
  const referrer=document.createElement('meta');
  referrer.name='referrer';
  referrer.content='no-referrer';
  document.head.append(referrer);
  window.stop();
  location.replace('https://hub-pc.tagims.com/');
})();
