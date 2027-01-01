/* AuroraDocs — core script. Built by build-core.js from the files below; do not edit by hand.
 * Plugins are not included: load them from plugins/ after this file.
 * Minified twin: dist/auroradocs.min.js */

/* ===== ../AuroraToasts/dist/auroratoasts.min.js ===== */
!function(t,e){var o=function(){"use strict";var t=["top-right","bottom-right","top-left","bottom-left"],e=["ok","info","warning","error"],o=[],n=[],r=[],i=0,a=!1,c=null,u=!1,l=[],s=null,f=null,d=0,h=0,p={close:"Close",retry:"Retry",undo:"Undo",loading:"Working…",success:"Done.",error:"Something went wrong.",count:"{count} times"};function m(t,e,o){var n=document.createElement(t);return e&&Object.keys(e).forEach((function(t){var o=e[t];null!=o&&!1!==o&&("text"===t?n.textContent=o:"class"===t?n.className=o:!0===o?n.setAttribute(t,""):n.setAttribute(t,String(o)))})),(o||[]).forEach((function(t){null!=t&&!1!==t&&n.appendChild("string"==typeof t?document.createTextNode(t):t)})),n}function y(o){var n=o&&"object"==typeof o?o:{},r=function(t){if("number"==typeof t&&isFinite(t))return t;if(!t||"object"!=typeof t||Array.isArray(t))return null;var o={};return e.forEach((function(e){"number"==typeof t[e]&&isFinite(t[e])&&(o[e]=t[e])})),o}(n.timeOut),i=void 0===n.history?20:Math.floor(Number(n.history));return{position:t.indexOf(n.position)>=0?n.position:"top-right",max:"number"==typeof n.max&&n.max>0?Math.min(n.max,6):4,timeOut:r,newestAtEdge:!0===n.newestAtEdge,compact:!0===n.compact,history:isFinite(i)?Math.max(0,Math.min(100,i)):20}}function v(t){var e=t&&"object"==typeof t&&!Array.isArray(t)?t:{},o={};return Object.keys(p).forEach((function(t){o[t]=null!=e[t]&&""!==e[t]?String(e[t]):p[t]})),o}var g=["position","compact","dismissible","pinned","priority"];function b(t){return t.card.position||t.owner.config.position}function E(t){return!1!==t.card.dismissible}function w(t){var e=function(t){return t.card.priority||"normal"}(t);return"low"===e?0:"high"===e?2:1}function x(t,e){(t.cardVarNames||[]).forEach((function(e){t.el.style.removeProperty(e)}));var o=[];Object.keys(e||{}).forEach((function(n){0===n.indexOf("--")&&(t.el.style.setProperty(n,e[n]),o.push(n))})),t.cardVarNames=o}function k(t,e,o){var n=t[e];if("function"==typeof n)try{n.apply(null,o)}catch(t){"undefined"!=typeof console&&console.error&&console.error("AuroraToasts "+e+" failed:",t)}}function C(t){if(t&&t.setAttribute){var e=t.getRootNode?t.getRootNode():null;!e||"undefined"!=typeof document&&e===document?t.removeAttribute("data-aurora-page-theme"):t.setAttribute("data-aurora-page-theme",function(){if("undefined"==typeof document||!document.body||!document.body.getAttribute)return"";var t=document.body.getAttribute("data-theme");return"light"===t||"dark"===t||"hc"===t?t:""}()||"system")}}function A(){n.forEach((function(t){t.gone||C(t.el)}))}function O(t){return"aurora-toast aurora-toast-"+t.kind+("auto"===(e=t.owner).theme||"light"===e.theme||"dark"===e.theme||"hc"===e.theme?" aurora-theme-"+e.theme:"")+(function(t){return null===t.card.compact?t.owner.config.compact:t.card.compact}(t)?" aurora-toast-compact":"")+(t.actions&&t.actions.length>1?" aurora-toast-multi":"")+(t.fading?" aurora-toast-out":"")+(t.paused?" aurora-toast-paused":"");var e}function L(t){t.countEl.textContent=t.count>1?"×"+t.count:"",t.count>1?(t.countEl.removeAttribute("aria-hidden"),t.countEl.setAttribute("aria-label",(t.owner.labels.count||p.count).split("{count}").join(String(t.count)))):(t.countEl.setAttribute("aria-hidden","true"),t.countEl.removeAttribute("aria-label"))}function S(t){if("undefined"==typeof document||!document.body)return null;var e=t;if("function"==typeof e)try{e=e()}catch(t){e=null}return"string"==typeof e&&(e=document.querySelector(e)),(!e||1!==e.nodeType&&11!==e.nodeType)&&(e=document.body),e}function j(t,e){var o=e?t.alert:t.live;return o&&o.parentNode===t.root||(o=m("div",{class:"aurora-toasts-live",role:e?"alert":"status","aria-live":e?"assertive":"polite"}),t.root.insertBefore(o,t.root.firstChild),e?t.alert=o:t.live=o),o}function T(t,e,o){var n=j(t,o);setTimeout((function(){for(n.appendChild(m("div",{text:e}));n.children.length>3;)n.removeChild(n.firstElementChild)}),60)}function _(){n.forEach((function(t){document.hidden?t.hold():t.arm()}))}function N(t){return"success"===t?"✓":"info"===t?"i":"!"}function M(t,e,o,n){if(null!=o)return o>0?Number(o):0;var r=function(t,e){var o=t.timeOut;if("number"==typeof o)return o;if(o&&"object"==typeof o){var n=o["success"===e?"ok":e];if("number"==typeof n)return n}return 4e3}(t,n);return r>0?r+Math.min(r,40*Math.max(0,e.length-40)):0}function P(t){return t.hovered||t.owner.held||t.el.contains(document.activeElement)}function V(t){t.progress.hidden=t.left<=0,t.left<=0||(t.progress.style.setProperty("--aurora-toast-duration",t.left+"ms"),t.progress.style.animation="none",t.progress.offsetWidth,t.progress.style.animation="")}function W(t,e,o){var r=t.rootEntry;if(r)for(var i=o||t.config.position;;){var a=n.filter((function(t){return t.rootEntry===r&&t.position===i}));if(!a.length)return;var c=t.config.max;if(a.forEach((function(t){t.owner.config.max<c&&(c=t.owner.config.max)})),a.length<=c)return;var u=a.filter((function(t){return t.el.contains(document.activeElement)}))[0],l=a.filter((function(t){return t!==e&&t!==u&&!(!0===t.card.pinned)})),s=l.filter((function(t){return!P(t)}));if(s.length||(s=l),!s.length)return;var f=Math.min.apply(null,s.map(w)),d=s.filter((function(t){return w(t)===f})),h=[];a.forEach((function(t){var e=h.filter((function(e){return e.owner===t.owner}))[0];e?e.n++:h.push({owner:t.owner,n:1})})),h.sort((function(t,e){return e.n-t.n}));for(var p=null,m=0;m<h.length&&!p;m++)p=d.filter((function(t){return t.owner===h[m].owner}))[0]||null;K(p||d[0],null,"trim")}}function R(){o.slice().forEach((function(t){Object.keys(t.hosts).forEach((function(e){t.hosts[e]&&t.hosts[e].style.removeProperty("--aurora-toast-shift")})),"undefined"!=typeof window&&window.matchMedia&&window.matchMedia("(max-width: 480px)").matches&&["top","bottom"].forEach((function(e){var o=t.hosts[e+"-right"],n=t.hosts[e+"-left"];if(o&&n&&o.isConnected&&n.isConnected){var r=Math.round(o.getBoundingClientRect().height);r>0&&n.style.setProperty("--aurora-toast-shift",("top"===e?r+8:-(r+8))+"px")}}))}))}function F(){if("undefined"!=typeof window&&"undefined"!=typeof document&&document.documentElement){var t=window.visualViewport,e=t&&t.height?Math.round(t.height):window.innerHeight||0,o=t&&window.innerHeight?Math.max(0,Math.round(window.innerHeight-t.height-(t.offsetTop||0))):0,n=document.documentElement.style;e>0?n.setProperty("--aurora-toast-vvh",e+"px"):n.removeProperty("--aurora-toast-vvh"),o>0?n.setProperty("--aurora-toast-keyboard",o+"px"):n.removeProperty("--aurora-toast-keyboard"),R()}}function B(t){if(t&&"function"==typeof t.showPopover)try{"function"==typeof t.hidePopover&&t.matches(":popover-open")&&t.hidePopover(),t.showPopover()}catch(t){}}function z(t){for(var e=0;e<r.length;e++)if(r[e].scope===t)return r[e];var o={scope:t,list:[]};return r.push(o),o}function D(t){if("undefined"==typeof document)return null;var e,o=t&&t.root&&t.root.getRootNode?t.root.getRootNode():document;o&&"function"==typeof o.querySelectorAll||(o=document);try{e=Array.prototype.slice.call(o.querySelectorAll("dialog:modal"))}catch(t){return null}var n=z(o);return n.list=n.list.filter((function(t){return t&&t.isConnected&&t.getRootNode()===o&&e.indexOf(t)>=0})),e.forEach((function(t){t&&t.isConnected&&n.list.indexOf(t)<0&&n.list.push(t)})),n.list.length?n.list[n.list.length-1]:null}function q(t){if(t&&t.root){var e=D(t)||t.root;Object.keys(t.hosts).forEach((function(o){var n=t.hosts[o];n&&n.isConnected&&(n.parentNode!==e&&e.insertBefore(n,e.firstChild),B(n))}))}}function H(t){var e=t&&t.target;if(e&&"DIALOG"===String(e.tagName||"").toUpperCase()){var n=z(e.getRootNode?e.getRootNode():document),r=n.list.indexOf(e);r>=0&&n.list.splice(r,1);var i=!1;try{i=e.isConnected&&"function"==typeof e.matches&&e.matches("dialog:modal")}catch(t){i=!(!e.isConnected||!e.open)}i&&n.list.push(e),o.slice().forEach(q),R()}}function U(t,e){var o=D(t)||t.root,n=t.hosts[e];return n&&n.parentNode?(n.parentNode!==o&&o.insertBefore(n,o.firstChild),B(n),n):(n=m("div",{class:"aurora-toasts",popover:"manual"}),"bottom-right"!==e&&"bottom-left"!==e||n.classList.add("aurora-toasts-bottom"),"top-left"!==e&&"bottom-left"!==e||n.classList.add("aurora-toasts-left"),o.insertBefore(n,o.firstChild),t.hosts[e]=n,B(n),n)}function G(t,e){t&&e&&!e.children.length&&(Object.keys(t.hosts).forEach((function(o){t.hosts[o]===e&&delete t.hosts[o]})),e.parentNode&&e.remove())}function I(t){var e={label:String(t.label)};return["href","target","rel"].forEach((function(o){void 0!==t[o]&&(e[o]=t[o])})),e}function $(t){var e=X(t);if(!e.length)return null;var o=e.map(I);return Array.isArray(t)||1!==o.length?o:o[0]}function J(t){var e={};return g.forEach((function(o){t&&void 0!==t[o]&&(e[o]=t[o])})),e}function K(t,e,o){if(!t.gone){t.gone=!0,t.started=0,t.left=0,clearTimeout(t.timer),clearTimeout(t.fadeTimer),function(t,e){var o=t.owner;if(o&&!o._destroyed&&o._history&&o.config.history)for(o._history.push({text:t.text,type:t.kind,tag:t.tag,reason:e,at:Date.now(),timeout:t.timeout,action:$(t.actionArg),card:J(t.card)});o._history.length>o.config.history;)o._history.shift()}(t,o||"close");var r=t.el.parentNode,i=t.rootEntry;t.el.remove(),G(i,r);var a=n.indexOf(t);a>=0&&n.splice(a,1),R(),e&&e.isConnected&&"function"==typeof e.focus&&e.focus({preventScroll:!0}),k(t.owner,"onClose",[t.el,o||"close"])}}function Q(t){var e=t.prevFocus;if(e&&e.isConnected&&e!==document.body&&"function"==typeof e.focus)return e;var o=t.owner.focusTarget;if("function"==typeof o)try{o=o(t)}catch(t){o=null}return"string"==typeof o&&document.querySelector&&(o=document.querySelector(o)),o&&o.isConnected&&o!==document.body&&"function"==typeof o.focus?o:null}function X(t){return(Array.isArray(t)?t:[t]).filter((function(t){return t&&"object"==typeof t&&null!=t.label&&""!==t.label}))}function Y(t,e){var o=X(e),n="undefined"!=typeof document?document.activeElement:null,r=-1;if(n&&t.actWrap&&t.actWrap.contains(n))for(var i=t.actWrap.children,a=0;a<i.length;a++)if(i[a]===n){r=a;break}if(t.actions=o,!o.length)return t.actWrap&&(t.actWrap.remove(),t.actWrap=null),void(r>=0&&t.close&&t.close.isConnected&&!t.close.hidden&&t.close.focus({preventScroll:!0}));for(t.actWrap||(t.actWrap=m("span",{class:"aurora-toast-actions"}),t.el.insertBefore(t.actWrap,t.close));t.actWrap.firstChild;)t.actWrap.removeChild(t.actWrap.firstChild);if(o.forEach((function(e){var o=function(t){var e=String(null==t?"":t).replace(/[\u0000-\u001f\u007f]/g,"").trim();if(!e)return"";var o=e.replace(/\s+/g,""),n=/^([a-z][a-z0-9+.-]*):/i.exec(o);return n&&!/^(?:https?|mailto|tel|sms)$/i.test(n[1])?"":e}(e.href),n={class:"aurora-toast-action",text:String(e.label)};if(o){n.href=o,e.target&&(n.target=String(e.target));var r=e.rel||("_blank"===String(e.target||"")?"noopener noreferrer":"");r&&(n.rel=String(r))}else n.type="button";var i=m(o?"a":"button",n);i.addEventListener("click",(function(o){t.dismiss(!0,"action"),"function"==typeof e.onClick&&e.onClick(o,t.el)})),t.actWrap.appendChild(i)})),r>=0){var c=t.actWrap.children[r]||null;if(!c&&t.close&&t.close.isConnected&&!t.close.hidden&&(c=t.close),c)try{c.focus({preventScroll:!0})}catch(t){c.focus()}}}function Z(t,e){t.owner.config.newestAtEdge?e.insertBefore(t.el,e.firstChild):e.appendChild(t.el)}function tt(t,e,o){if(t.rootEntry!==e||t.el.parentNode!==e.hosts[o]||t.position!==o){var n="undefined"!=typeof document?document.activeElement:null,r=!(!n||!t.el.contains(n)||"function"!=typeof n.focus),i=t.el.parentNode,a=t.rootEntry;if(t.el.remove(),G(a,i),t.rootEntry=e,t.position=o,Z(t,U(e,o)),C(t.el),r&&document.activeElement!==n)try{n.focus({preventScroll:!0})}catch(t){try{n.focus()}catch(t){}}}}function et(t){return!!t&&(t===document.body||(11===t.nodeType?!t.host||t.host.isConnected:t.isConnected))}function ot(t){return!(!t||!t.root||(et(t.root)?(t.connected=!0,0):t.connected))}function nt(t){var e=S(t.container);return e&&e!==document.body&&t._lostRoot===e&&!et(e)?document.body:e}function rt(t,e){var n=t.rootEntry;if(n&&n.root===e)return n;var r=function(t){for(var e=0;e<o.length;e++)if(o[e].root===t)return o[e];var n={root:t,live:null,alert:null,hosts:{},connected:!1,managers:[]};return o.push(n),n}(e);if(n){var i=n.managers.indexOf(t);i>=0&&n.managers.splice(i,1)}return r.managers.indexOf(t)<0&&r.managers.push(t),t.rootEntry=r,j(r,!1),j(r,!0),et(e)&&(r.connected=!0),e!==document.body&&!c&&"undefined"!=typeof MutationObserver&&"undefined"!=typeof document&&document.body&&((c=new MutationObserver((function(t){for(var e=!1,n=0;n<o.length;n++)if(o[n].root!==document.body){e=!0;break}if(e){for(var r=!1,i=!1,a=0;a<t.length;a++)"attributes"!==t[a].type?t[a].removedNodes&&t[a].removedNodes.length&&(r=!0):"data-theme"===t[a].attributeName&&(i=!0);if(i&&A(),!r)for(var c=0;c<o.length;c++)if(o[c].root!==document.body&&!o[c].connected&&et(o[c].root)){r=!0;break}r&&it()}}))).observe(document.body,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["data-theme"]}),A()),r}function it(){if("undefined"!=typeof document&&!u){u=!0;try{o.slice().forEach((function(t){ot(t)||(n.slice().forEach((function(e){e.rootEntry===t&&K(e,null,"destroy")})),t.managers.slice().forEach((function(e){e.rootEntry===t&&(e.rootEntry=null,e._lostRoot=t.root)})),at(t))}))}finally{u=!1}}}function at(t){t.live&&(t.live.remove(),t.live=null),t.alert&&(t.alert.remove(),t.alert=null),Object.keys(t.hosts).forEach((function(e){var o=t.hosts[e];o&&o.remove(),delete t.hosts[e]})),t.managers=[];var e=o.indexOf(t);e>=0&&o.splice(e,1)}function ct(e,o,r,i,c,u,l,s){if(e._destroyed||"undefined"==typeof document||!document.body)return null;if(!function(t){if(t.rootEntry){if(ot(t.rootEntry))return t.rootEntry;it()}var e=nt(t);return e?rt(t,e):null}(e))return null;var f,d,p,y=e.config,v=e.rootEntry,w=(d=(f=l)&&"object"==typeof f&&!Array.isArray(f)?f:{},p={position:null,compact:null,dismissible:null,pinned:null,priority:null},t.indexOf(d.position)>=0&&(p.position=d.position),"boolean"==typeof d.compact&&(p.compact=d.compact),"boolean"==typeof d.dismissible&&(p.dismissible=d.dismissible),"boolean"==typeof d.pinned&&(p.pinned=d.pinned),"low"!==d.priority&&"normal"!==d.priority&&"high"!==d.priority||(p.priority=d.priority),p),A=function(t){return"ok"===t?"success":"warning"===t||"error"===t?t:"info"}(r),S=String(null==o?"":o),j=null==c?"":String(c),B=w.position||y.position;q(v);for(var z=null,D=0;D<n.length;D++){var G=n[D];if(G.owner===e&&!G.fading&&G.rootEntry===v&&(j?G.tag===j:G.position===B&&""===G.tag&&G.kind===A&&G.text===S)){z=G;break}}if(z){z.hold();var I=z.kind!==A||z.text!==S;z.card=function(t,e){var o={};return g.forEach((function(n){o[n]=null!==e[n]?e[n]:t&&void 0!==t[n]?t[n]:null})),o}(z.card,w);var $=b(z);z.kind=A,z.icon.textContent=N(A),z.label.textContent=S,z.text=S,z.timeout=i,z.actionArg=u,z.promiseToken=s||null,z.count=j?1:z.count+1,L(z),z.close.hidden=!E(z),z.close.setAttribute("aria-label",e.labels.close),Y(z,u);var J=M(y,S,i,A);return z.left=J,z.paused=J>0,tt(z,v,$),z.el.className=O(z),V(z),W(e,z,$),z.arm(),I&&T(v,S,"error"===A),R(),z.el}var X=U(v,B),et=M(y,S,i,A),at=m("div",{class:"aurora-toast aurora-toast-"+A});"rtl"===e.direction&&at.setAttribute("dir","rtl");var ct=m("span",{class:"aurora-toast-icon","aria-hidden":"true",text:N(A)});at.appendChild(ct);var ut="aurora-toast-text-"+ ++h,lt=m("span",{id:ut,class:"aurora-toast-text",text:S});at.appendChild(lt);var st=m("span",{class:"aurora-toast-count",role:"img","aria-hidden":"true"});at.appendChild(st);var ft=m("button",{type:"button",class:"aurora-toast-close","aria-label":e.labels.close,"aria-describedby":ut},[m("span",{text:"×","aria-hidden":"true"})]);at.appendChild(ft);var dt=m("span",{class:"aurora-toast-progress","aria-hidden":"true"});at.appendChild(dt);var ht={el:at,icon:ct,label:lt,countEl:st,count:1,close:ft,progress:dt,text:S,kind:A,tag:j,timeout:i,actionArg:u,card:w,timer:0,fadeTimer:0,promiseToken:s||null,owner:e,rootEntry:v,gone:!1,fading:!1,paused:et>0,hovered:!1,position:B,left:et,started:0,arm:null,hold:null,dismiss:null,actions:[],actWrap:null,prevFocus:null,cardVarNames:[]};return ft.hidden=!E(ht),Y(ht,u),L(ht),at.className=O(ht),n.push(ht),ht.dismiss=function(t,e){if(!ht.gone&&!ht.fading){var o=t?Q(ht):null;ht.fading=!0,ht.hold(),at.classList.add("aurora-toast-out"),ht.fadeTimer=setTimeout((function(){ht.fadeTimer=0;var t=document.activeElement,n=ht.el.contains(t)||t===document.body||!t;K(ht,n?o:null,e||"close")}),160)}},ht.arm=function(){ht.fading||ht.started||ht.left<=0||document.hidden||P(ht)||(ht.started=Date.now(),ht.timer=setTimeout((function(){P(ht)?ht.hold():ht.dismiss(!1,"timeout")}),ht.left),ht.paused=!1,at.classList.remove("aurora-toast-paused"))},ht.hold=function(){ht.started&&(ht.left=Math.max(0,ht.left-(Date.now()-ht.started)),ht.started=0),clearTimeout(ht.timer),ht.left>0&&(ht.paused=!0,at.classList.add("aurora-toast-paused"))},ft.addEventListener("click",(function(){E(ht)&&ht.dismiss(!0,"close")})),at.addEventListener("keydown",(function(t){"Escape"===t.key&&E(ht)&&(t.preventDefault(),t.stopPropagation(),ht.dismiss(!0,"escape"))})),at.addEventListener("pointerenter",(function(t){"touch"!==t.pointerType&&(ht.hovered=!0,ht.hold())})),at.addEventListener("pointerleave",(function(t){"touch"!==t.pointerType&&(ht.hovered=!1,ht.arm())})),at.addEventListener("focusin",(function(t){var e=t.relatedTarget;e&&e!==at&&!at.contains(e)?ht.prevFocus=e:e||(ht.prevFocus=null),ht.hold()})),at.addEventListener("focusout",ht.arm),x(ht,e.cardVars),Z(ht,X),C(at),a||(a=!0,document.addEventListener("visibilitychange",_),document.addEventListener("toggle",H,!0),window.addEventListener("resize",F),window.visualViewport&&(window.visualViewport.addEventListener("resize",F),window.visualViewport.addEventListener("scroll",F)),F()),V(ht),T(v,S,"error"===A),W(e,ht,B),ht.arm(),R(),k(e,"onShow",[at]),at}function ut(t,o){if(t._destroyed)return t;var r=o&&"object"==typeof o?o:{},i=t.theme,a=t.direction,c=t.labels,u=t.config,l=t.cardVars;t.config=y(r),void 0!==r.theme&&(t.theme=r.theme||""),void 0!==r.direction&&(t.direction=r.direction||""),void 0!==r.labels?(t.labels=v(r.labels),null!=r.closeLabel&&""!==r.closeLabel&&(t.labels.close=String(r.closeLabel))):void 0!==r.closeLabel&&(t.labels=v(t.labels),t.labels.close=null==r.closeLabel||""===r.closeLabel?p.close:String(r.closeLabel)),void 0!==r.focusTarget&&(t.focusTarget=r.focusTarget||null),void 0!==r.container&&r.container!==t.container&&(t.container=r.container,t._lostRoot=null),void 0!==r.onShow&&(t.onShow="function"==typeof r.onShow?r.onShow:null),void 0!==r.onClose&&(t.onClose="function"==typeof r.onClose?r.onClose:null),void 0!==r.cardVars&&(t.cardVars=function(t){if(!t||"object"!=typeof t||Array.isArray(t))return{};var e={};return Object.keys(t).forEach((function(o){0===o.indexOf("--")&&null!=t[o]&&(e[o]=String(t[o]))})),e}(r.cardVars));var s=!function(t,o){var n=t.timeOut,r=o.timeOut;if(n===r)return!0;if("number"==typeof n||"number"==typeof r||!n||!r)return!1;for(var i=0;i<e.length;i++)if(n[e[i]]!==r[e[i]])return!1;return!0}(u,t.config),f=u.newestAtEdge!==t.config.newestAtEdge,d=!function(t,e){var o=t||{},n=e||{},r=Object.keys(o),i=Object.keys(n);if(r.length!==i.length)return!1;for(var a=0;a<r.length;a++)if(o[r[a]]!==n[r[a]])return!1;return!0}(l,t.cardVars),h=!function(t,e){for(var o=Object.keys(p),n=0;n<o.length;n++)if(t[o[n]]!==e[o[n]])return!1;return!0}(c,t.labels);t._history.length>t.config.history&&(t._history=t._history.slice(t._history.length-t.config.history));var m=t.rootEntry;if("undefined"!=typeof document&&document.body){var g=nt(t);t.rootEntry&&t.rootEntry.root===g||rt(t,g)}return(t.theme!==i||t.direction!==a||h||u.compact!==t.config.compact||d)&&function(t){n.forEach((function(e){e.owner!==t||e.fading||e.gone||(e.el.className=O(e),C(e.el),"rtl"===t.direction?"rtl"!==e.el.getAttribute("dir")&&e.el.setAttribute("dir","rtl"):e.el.hasAttribute("dir")&&e.el.removeAttribute("dir"),e.close.setAttribute("aria-label",t.labels.close),L(e),x(e,t.cardVars))}))}(t),t.rootEntry&&function(t,e,o){var r=t.rootEntry;if(r){var i=t.config,a={};n.slice().forEach((function(n){if(n.owner===t&&!n.gone&&!n.fading){var c=b(n);if(a[c]=!0,(o||n.rootEntry!==r||n.position!==c)&&tt(n,r,c),e){var u=M(i,n.text,n.timeout,n.kind);clearTimeout(n.timer),n.started=0,n.left=u,n.paused=u>0,n.el.className=O(n),V(n),n.arm()}}})),Object.keys(a).forEach((function(e){W(t,null,e)})),R()}}(t,s,f),m&&m!==t.rootEntry&&!m.managers.length&&at(m),t}function lt(t){var e={config:y({}),theme:"",direction:"",labels:v(),container:void 0,focusTarget:null,cardVars:{},onShow:null,onClose:null,held:!1,rootEntry:null,_lostRoot:null,_history:[],_destroyed:!1,configure:function(t){return ut(e,t)},show:function(t,o,n,r,i,a){return ct(e,t,o,n,r,i,a)},close:function(t){return function(t,e){if(null==e||""===e)return!1;for(var o=!(!e||1!==e.nodeType),r=o?"":String(e),i=0;i<n.length;i++){var a=n[i];if(a.owner===t&&!a.gone&&(o?a.el===e:a.tag===r))return K(a,a.el.contains(document.activeElement)?Q(a):null,"api"),!0}return!1}(e,t)},clear:function(){return function(t){var e=n.filter((function(e){return e.owner===t&&!e.gone}));return e.forEach((function(t){K(t,t.el.contains(document.activeElement)?Q(t):null,"clear")})),e.length}(e)},hold:function(){return e.held=!0,n.forEach((function(t){t.owner!==e||t.gone||t.fading||t.hold()})),e},resume:function(){return e.held=!1,n.forEach((function(t){t.owner!==e||t.gone||t.fading||t.arm()})),e},history:function(){return e._history.map((function(t){return{text:t.text,type:t.type,tag:t.tag,reason:t.reason,at:t.at,timeout:t.timeout,action:$(t.action)}}))},clearHistory:function(){var t=e._history.length;return e._history=[],t},replay:function(t){var o=e._history[t];return o?ct(e,o.text,o.type,o.timeout,o.tag,o.action,o.card):null},promise:function(t,o){var r=o&&"object"==typeof o?o:{},i=null!=r.tag&&""!==r.tag?String(r.tag):"aurora-toast-promise-"+ ++d,a=function(t){var e=r.card&&"object"==typeof r.card?r.card:{},o={};return Object.keys(e).forEach((function(t){o[t]=e[t]})),Object.keys(t||{}).forEach((function(e){o[e]=t[e]})),o},c=a({pinned:!(!r.card||!0!==r.card.pinned)}),u=function(t){if(e._destroyed)return!1;for(var o=0;o<n.length;o++){var r=n[o];if(r.owner===e&&r.promiseToken===t&&!r.gone&&!r.fading)return!0}return!1},l=function(o,n){if(u(n)){var a=function(t){if("function"==typeof r.error)try{return r.error(t)}catch(t){return e.labels.error}return null!=r.error?r.error:e.labels.error}(o);if(u(n)){var l=[];"function"==typeof t&&!1!==r.retry&&l.push({label:null!=r.retryLabel?r.retryLabel:e.labels.retry,onClick:function(){e._destroyed||s().catch((function(){}))}}),ct(e,a,"error",r.errorTimeOut,i,l.length?l:null,c,n)}}},s=function(){var o,n=++d;ct(e,null!=r.loading?r.loading:e.labels.loading,"info",0,i,null,a({pinned:!0}),n);try{o="function"==typeof t?t():t}catch(t){o=Promise.reject(t)}return Promise.resolve(o).then((function(t){if(!u(n))return t;var o,a=[];try{o="function"==typeof r.success?r.success(t):null!=r.success?r.success:e.labels.success,"function"==typeof r.undo&&a.push({label:null!=r.undoLabel?r.undoLabel:e.labels.undo,onClick:function(){r.undo(t)}})}catch(t){throw l(t,n),t}return u(n)?(ct(e,o,r.type||"ok",r.timeOut,i,a.length?a:null,c,n),t):t}),(function(t){if(!u(n))throw t;throw l(t,n),t}))};return s()},destroy:function(){!function(t){if(!t._destroyed){t._destroyed=!0,i=Math.max(0,i-1),n.slice().forEach((function(e){e.owner===t&&K(e,null,"destroy")})),t._history=[];var e=t.rootEntry;if(t.rootEntry=null,e){var o=e.managers.indexOf(t);o>=0&&e.managers.splice(o,1),e.managers.length||at(e)}i||(r=[],c&&(c.disconnect(),c=null),a&&(document.removeEventListener("visibilitychange",_),document.removeEventListener("toggle",H,!0),window.removeEventListener("resize",F),window.visualViewport&&(window.visualViewport.removeEventListener("resize",F),window.visualViewport.removeEventListener("scroll",F)),document.documentElement&&document.documentElement.style&&(document.documentElement.style.removeProperty("--aurora-toast-vvh"),document.documentElement.style.removeProperty("--aurora-toast-keyboard")),a=!1))}}(e)},release:function(){e.destroy()}};return ut(e,t),i++,e}function st(t){for(var e=t&&"object"==typeof t?t:{},o=null==e.hub?"default":String(e.hub),n=S(e.container),r=0;r<l.length;r++){var i=l[r];if(i.name===o&&i.root===n&&!i.manager._destroyed)return i.refs=(i.refs||1)+1,i.manager}var a=lt(e),c=a.destroy,u={name:o,root:n,manager:a,refs:1};return a.destroy=function(){u.refs=0;var t=l.indexOf(u);t>=0&&l.splice(t,1),c()},a.release=function(){a._destroyed||(u.refs=Math.max(0,(u.refs||0)-1),u.refs||a.destroy())},l.push(u),a}function ft(t){if(Array.isArray(t))return t.map(ft);if(!t||"[object Object]"!==Object.prototype.toString.call(t))return t;var e={};return Object.keys(t).forEach((function(o){e[o]=ft(t[o])})),e}function dt(t){var e=void 0!==t,o=t&&"object"==typeof t?t:{};return e&&(f=function(t){var e={};return Object.keys(t||{}).forEach((function(o){e[o]=ft(t[o])})),e}(o)),!s||s._destroyed?s=st(e?o:f||{}):e&&s.configure(o),s}return{create:lt,hub:st,toast:function(t,e,o,n,r,i){if("undefined"==typeof document||!document.body)return null;var a=String(null==t?"":t).toLowerCase();return"success"===a&&(a="ok"),"ok"!==a&&"warning"!==a&&"error"!==a&&(a="info"),dt().show(e,a,o,n,r,i)},config:dt,promise:function(t,e){return dt().promise(t,e)},clear:function(){return s&&!s._destroyed?s.clear():0},close:function(t){return!(!s||s._destroyed)&&s.close(t)},sides:t.slice(),version:"1.3.0"}}();"object"==typeof module&&module&&module.exports&&(module.exports=o),t&&(t.AuroraToasts=o,t.toast=o.toast)}("undefined"!=typeof globalThis?globalThis:"undefined"!=typeof window?window:this);

/* ===== auroradocs.js ===== */
/*!
 * AuroraDocs 1.0.2 — plain JavaScript WYSIWYG editor, MIT licensed (see LICENSE).
 * No document.execCommand(): every edit is a DOM/Range operation. This file holds the
 * class and lifecycle; the other core files are listed in build-core.js.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.2';
  var instanceCounter = 0;
  var pluginRegistry = Object.create(null);
  // Icon markup by source. Only successful fetches are cached, so a failure can be retried.
  var iconCache = Object.create(null);
  // One request per source, shared by every editor and every call while it is in flight.
  var iconFetches = Object.create(null);
  // When a source failed, so a burst of renders does not hammer a missing file.
  var iconMisses = Object.create(null);
  var ICON_RETRY_MS = 30000;

  /**
   * Where the editor's own files came from. A default iconPath resolves against this, not the page:
   * dist/ and icons/ ship side by side, so a page that loads the editor from a CDN or node_modules
   * still finds its artwork. An explicit iconPath stays page-relative, as documented.
   */
  var SCRIPT_ROOT = null;
  function scriptRoot() {
    if (SCRIPT_ROOT !== null) return SCRIPT_ROOT;
    var base = '';
    if (typeof document !== 'undefined') {
      var el = document.currentScript;
      if (!el || !el.src) {
        // A module script has no currentScript, so look for the editor's own tag instead.
        var scripts = document.getElementsByTagName('script');
        for (var i = scripts.length - 1; i >= 0; i--) {
          if (/\/auroradocs[^/]*\.js(?:\?|#|$)/i.test(scripts[i].src || '')) { el = scripts[i]; break; }
        }
      }
      if (el && el.src) {
        // dist/ and js/ hold the editor; icons/ sits one level up, beside them.
        base = el.src.replace(/[?#].*$/, '').replace(/\/(?:dist|js)\/[^/]*$/, '/').replace(/\/[^/]*$/, '/');
      }
    }
    SCRIPT_ROOT = base;
    return base;
  }

  // Icons/sprite.svg is one transport for the whole set: fetched once, parsed into name -> markup.
  var spriteSymbols = Object.create(null);   // url -> { name: '<svg …>' } on success
  var spriteFetches = Object.create(null);   // url -> Promise while a request is in flight
  var spriteMisses = Object.create(null);    // url -> time of the last failure

  function parseSprite(text) {
    var out = Object.create(null);
    if (typeof DOMParser === 'undefined' || !text) return out;
    // Through the editor's HTML policy: parsing a plain string here is a Trusted Types violation,
    // and the sprite arrives from the network like any other HTML-ish input.
    var doc = new DOMParser().parseFromString(AuroraDocs.html(text), 'image/svg+xml');
    if (!doc || doc.getElementsByTagName('parsererror').length) return out;
    var symbols = doc.getElementsByTagName('symbol');
    for (var i = 0; i < symbols.length; i++) {
      var id = (symbols[i].getAttribute('id') || '').replace(/^ad-/, '');
      if (!id) continue;
      // Carry the symbol's root presentation attributes (fill, stroke, stroke-width …) onto the
      // inline <svg>. Stroke-only icons put fill="none" stroke="currentColor" on their root,
      // so omitting them makes every line a zero-area filled shape: a blank toolbar icon.
      var rootAttrs = ['xmlns="http://www.w3.org/2000/svg"', 'viewBox="'
        + (symbols[i].getAttribute('viewBox') || '0 0 24 24') + '"', 'aria-hidden="true"'];
      for (var a = 0; a < symbols[i].attributes.length; a++) {
        var attr = symbols[i].attributes[a];
        if (/^(?:id|viewBox|xmlns|aria-hidden|focusable)$/i.test(attr.name)) continue;
        rootAttrs.push(attr.name + '="' + String(attr.value).replace(/&/g, '&amp;')
          .replace(/"/g, '&quot;').replace(/</g, '&lt;') + '"');
      }
      out[id] = '<svg ' + rootAttrs.join(' ') + '>' + symbols[i].innerHTML + '</svg>';
    }
    return out;
  }

  /** One request per sprite, shared by every editor and every icon that wants it. */
  function loadSprite(url) {
    if (spriteSymbols[url] !== undefined) return Promise.resolve(spriteSymbols[url]);
    if (spriteFetches[url]) return spriteFetches[url];
    if (spriteMisses[url] && Date.now() - spriteMisses[url] < ICON_RETRY_MS) return Promise.resolve(null);
    var job = fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      var symbols = parseSprite(text);
      if (!Object.keys(symbols).length) throw new Error('no symbols');
      spriteSymbols[url] = symbols;
      delete spriteMisses[url];
      return symbols;
    }).catch(function () {
      // A failed sprite is retried after the cooldown; until then the per-file path serves icons.
      spriteMisses[url] = Date.now();
      return null;
    }).then(function (result) {
      delete spriteFetches[url];
      return result;
    });
    spriteFetches[url] = job;
    return job;
  }

  // Icons are external SVG files (icons/<name>.svg). Override any of them with
  // options.icons = { bold: 'my/bold.svg' } or options.icons = { bold: '<svg ...>' }.
  var ICON_NAMES = [
    'bold', 'italic', 'underline', 'strike', 'clear', 'font', 'font-size', 'fore-color',
    'back-color', 'block-type', 'align-left', 'align-center', 'align-right', 'ul', 'ol', 'indent',
    'outdent', 'table',
    // One icon per contextual table action, so the Table ribbon is readable at a glance.
    'table-row-above', 'table-row-below', 'table-col-left', 'table-col-right',
    'table-row-delete', 'table-col-delete', 'table-merge-right', 'table-merge-down',
    'table-merge', 'table-split', 'table-header', 'table-caption', 'table-scope', 'table-delete',
    'image', 'link', 'unlink', 'video', 'audio', 'code', 'save',
    'undo', 'redo', 'find', 'help', 'about', 'mention', 'class', 'word-count', 'paste',
    'file-manager', 'color-picker', 'justify', 'fullscreen',
    'sub', 'sup', 'hr', 'code-block', 'quote', 'print', 'read-only', 'emoji', 'search', 'blocks',
    // Plugin toolbar icons. Each was shipped in icons/ but never requested, so its button showed text.
    'a11y', 'dir-auto', 'dir-clear', 'dir-ltr', 'dir-rtl', 'footnote', 'linkcheck', 'templates', 'map',
    // Plugin icons added with the toolbar cleanup, one per plugin command.
    'snippets', 'toc', 'checklist', 'revisions', 'comment', 'comment-list', 'markdown', 'spellcheck',
    'google-fonts', 'seo', 'cell-style', 'track', 'theme-select', 'forms'
  ];

  // Contextual table action icons: a full build fetches them the first time a table command is
  // drawn (see _ensureTableIcons), not at startup. The lite build has no table editor.
  var TABLE_ICON_PREFIX = 'table-';

  // Built-in English strings. lang/<code>.json files override these. Keeping the
  // English set inline means the editor still works when lang files can't be fetched.
  var DEFAULT_STRINGS = {
    // Keys below were previously only in lang/en.json, which English never loaded.
    characters: 'Characters', searchTitle: 'Find and replace',
    altPromptLabel: 'Describe this image', altPromptSave: 'Save description', altPromptDecorative: 'Decorative',
    altPromptTitle: 'Image needs alt text', altPromptOn: 'Alt-text prompts',
    altPromptHint: 'Say what the image shows, or mark it decorative if it adds nothing.',
    imageResize: 'Resize and rotate', imageResizeHandle: 'Resize image', imageRotateHandle: 'Rotate image', resizeColumn: 'Resize column',
    imageResizeOn: 'Image resize is on', imageResizeOff: 'Image resize is off',
    imageSlotsLabel: 'Choose image', imageSlotsTitle: 'Image slots', imageSlotsOn: 'Image slots',
    imageSlotsHint: 'Click a marked image to choose a different picture.',
    imageSlotsBadFile: 'That file cannot be used as an image.',
    editLink: 'Edit link', selectedWords: 'Selected', selected: 'Selected', words: 'Words', next: 'Next', prev: 'Previous', replace: 'Replace', replaceAll: 'All', searchClose: 'Close search', findPlaceholder: 'Find…', replacePlaceholder: 'Replace…', matchCase: 'Match case', matches: '{n} matches', noMatches: 'No matches', find: 'Find', preloadNone: 'None', preloadMetadata: 'Metadata only', preloadAuto: 'Automatic',
    wholeWord: 'Whole word', regex: 'Regex', selectionOnly: 'Selection only',
    invalidRegex: 'Invalid regular expression', regexTooLong: 'Regular expression is too long',
    searchTooLarge: 'Document is too large for a regular expression',
    matchesCapped: 'First {n} matches shown', regexTooSlow: 'Regular expression took too long and was stopped',
    regexUnsafe: 'Regular expression is too complex and was stopped',
    textCase: 'Text case', textCaseUpper: 'UPPERCASE', textCaseLower: 'lowercase', textCaseTitle: 'Title Case', textCaseSentence: 'Sentence case',
    spacing: 'Spacing', lineHeight: 'Line height', letterSpacing: 'Letter spacing', wordSpacing: 'Word spacing',
    spaceBefore: 'Space before', spaceAfter: 'Space after', firstLineIndent: 'First-line indent', spacingInvalid: 'Enter a valid spacing value.',
    listStyle: 'List style', listStyleNone: 'Place the caret in a list first.', listStart: 'Start number', listNumbering: 'Numbering',
    listDecimal: '1, 2, 3', listLowerAlpha: 'a, b, c', listUpperAlpha: 'A, B, C', listLowerRoman: 'i, ii, iii', listUpperRoman: 'I, II, III',
    listBullet: 'Bullet style', listDisc: 'Disc', listCircle: 'Circle', listSquare: 'Square', listNone: 'None', continueNumbering: 'Continue numbering',
    dateTime: 'Date and time', dateOnly: 'Date', timeOnly: 'Time', dateTimeBoth: 'Date and time', dateTimeInvalid: 'Enter a valid date or time.',
    sortAscending: 'Sort ascending', sortDescending: 'Sort descending', tableSortMerged: 'Tables with merged cells cannot be sorted.',
    bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough',
    clear: 'Remove formatting', font: 'Font', fontSize: 'Font size', blockType: 'Paragraph style',
    foreColor: 'Text colour', backColor: 'Background colour', alignLeft: 'Align left',
    alignCenter: 'Align centre', alignRight: 'Align right', ul: 'Bullet list', ol: 'Numbered list',
    indent: 'Indent', outdent: 'Outdent', table: 'Insert table', image: 'Insert / edit image',
    link: 'Insert / edit link', linkType: 'Link type', linkTypeWeb: 'Web address', linkTypeEmail: 'Email address',
    linkTypePhone: 'Phone number', linkTypeSms: 'SMS number', linkInvalid: 'Enter a valid {type}.',
    video: 'Insert / edit video', audio: 'Insert / edit audio',
    code: 'Code view', save: 'Save', undo: 'Undo', redo: 'Redo', help: 'Keyboard shortcuts',
    about: 'About AuroraDocs', more: 'More…', customColor: 'Custom colour', moreColours: 'Pick a colour…',
    noFont: 'Default font', current: 'Current', saved: 'Saved', unsaved: 'Unsaved changes',
    toastLoading: 'Working…', toastSuccess: 'Done.', toastError: 'Something went wrong.',
    toastRetry: 'Retry', toastUndo: 'Undo', toastCount: '{count} times',
    saveFailed: 'Save failed', saveNoForm: 'No enclosing form to submit',
    markupConfirm: 'Switching to plain text or email markup rewrites the document and cannot be undone. Continue?',
    markupPersistWarn: 'Formatting was removed by the markup switch; autosave and saved drafts now hold the converted document.',
    profileBadgeTitle: 'Document profile: {markup}. Open for link types and plugins.',
    profileTitle: 'Document profile',
    profileCurrent: 'Current profile', profileHtml: 'HTML', profileEmail: 'Email', profilePlain: 'Plain text',
    profileLinks: 'Allowed link types', profilePlugins: 'Active plugins',
    profileSkipped: 'Plugins off in this profile', profileMetadata: 'Save metadata version', profileNone: 'None',
    profileHint: 'Switching profile may convert or remove formatting. The editor asks before a lossy switch when confirmMarkup is enabled.',
    markupContentLossWarn: 'Content added through {source} lost formatting the current markup profile cannot keep.',
    markupContinue: 'Continue',
    draftMarkupWarn: 'This draft has formatting the current markup profile cannot keep; restoring it drops that formatting.',
    draftMarkupConfirm: 'Restoring this draft will drop formatting the current markup profile cannot keep. Restore it anyway?',
    saveInvalid: 'The form has invalid fields', saveFieldClash: 'The save field is used by radio buttons',
    notInCodeView: 'This command is not available in code view.',
    toolbar: 'Editor toolbar', editorArea: 'Editor content', wordCount: 'Words: {words} · Characters: {chars}',
    shortcuts: 'Keyboard shortcuts', command: 'Command', keys: 'Keys', close: 'Close',
    menuBarOpen: 'Text menu: open the menu', menuBarMove: 'Text menu: next or previous menu', menuBarLetter: 'Text menu: open the menu with its letter',
    apply: 'Apply', cancel: 'Cancel', insert: 'Insert', update: 'Update', remove: 'Remove',
    src: 'Source URL', alt: 'Alt text', title: 'Title', width: 'Width', height: 'Height',
    menus: 'Menus', ribbon: 'Ribbon', ribbonHome: 'Home',
    ribbonQuickAccess: 'Quick access toolbar', ribbonMoreGroups: 'More groups',
    ribbonMinimize: 'Minimize ribbon', ribbonExpand: 'Expand ribbon', ribbonOverflow: 'More',
    customizeRibbon: 'Customize ribbon', customizeRibbonHint: 'Choose the Quick Access buttons and the tabs shown on this ribbon. Changes apply immediately and are remembered for this editor.',
    customizeTabs: 'Visible tabs', quickAccess: 'Quick Access', addQuickAccess: 'Add a command…', moveUp: 'Move up', moveDown: 'Move down', reset: 'Reset',
    outline: 'Document outline', outlineEmpty: 'Add headings to see the outline.',
    printPreview: 'Print preview', printNow: 'Print', pageBreak: 'Page break',
    commandPalette: 'Search commands', commandPalettePlaceholder: 'Search commands…',
    commandPaletteEmpty: 'No matching commands', commandPaletteHint: 'Type to search. Enter runs the selected command.',
    groupHistory: 'History', groupText: 'Paragraph', groupFont: 'Font', groupInline: 'Format',
    groupColour: 'Colour', groupAlign: 'Align', groupLists: 'Lists', groupInsert: 'Insert',
    groupView: 'View', groupFile: 'File', groupAbout: 'Help', groupPlugins: 'Plugins', groupReview: 'Review',
    groupTableRows: 'Rows', groupTableCells: 'Cells', groupTableData: 'Table', groupImage: 'Image', groupLink: 'Link',
    tableTab: 'Table', imageTab: 'Image', linkTab: 'Link',
    tableCaption: 'Table caption', tableCaptionPlaceholder: 'Describe the table',
    tableScope: 'Header scope', tableScopeAuto: 'Automatic', tableScopeCol: 'Column header',
    tableScopeRow: 'Row header', tableScopeBoth: 'Row and column header', cellPosition: 'Row {row}, column {col}',
    align: 'Alignment', none: 'None', left: 'Left', center: 'Centre', right: 'Right',
    figure: 'Wrap in figure', caption: 'Caption', text: 'Text', url: 'URL', target: 'Open in',
    decorative: 'Decorative image', imageTooLarge: 'That image is too large to embed. Choose it from the file manager instead.',
    sources: 'Responsive sources', addSource: 'Add source', srcset: 'Srcset', mediaQuery: 'Media condition', mimeType: 'Type',
    sameWindow: 'Same window', newWindow: 'New window', chooseLink: 'Choose a saved link…',
    poster: 'Poster image', controls: 'Show controls', autoplay: 'Autoplay', loop: 'Loop',
    muted: 'Muted', preload: 'Preload', rows: 'Rows', cols: 'Columns', header: 'Header row',
    footer: 'Footer row', browse: 'Browse…', files: 'Files', upload: 'Upload', uploading: 'Uploading…', uploaded: 'Uploaded', fileManager: 'File manager', imageTitle: 'Image', linkTitle: 'Link',
    videoTitle: 'Video', audioTitle: 'Audio', tableTitle: 'Table', helpTitle: 'Keyboard shortcuts',
    aboutTitle: 'About AuroraDocs', version: 'Version', plugins: 'Plugins', language: 'Language',
    insertRowAbove: 'Insert row above', insertRowBelow: 'Insert row below',
    insertColLeft: 'Insert column left', insertColRight: 'Insert column right',
    deleteRow: 'Delete row', deleteCol: 'Delete column', deleteTable: 'Delete table',
    mergeRight: 'Merge with cell right', mergeDown: 'Merge with cell below',
    mergeSelection: 'Merge selected cells', splitCell: 'Split cell', toggleHead: 'Header row (thead)',
    toggleFoot: 'Footer row (tfoot)', tableTools: 'Table', cellTools: 'Cell', textTools: 'Text',
    mediaTools: 'Media', linkTools: 'Link', imageTools: 'Image', openLink: 'Open link',
    unlink: 'Remove link', editImage: 'Edit image', editVideo: 'Edit video', editAudio: 'Edit audio',
    removeMedia: 'Remove element', fontStyle: 'Style', fontUnit: 'Unit', applyFont: 'Apply font',
    normal: 'Normal', italicStyle: 'Italic', oblique: 'Oblique', weight: 'Weight', size: 'Size',
    paragraph: 'Paragraph', heading1: 'Heading 1', heading2: 'Heading 2', heading3: 'Heading 3',
    quote: 'Quote', preformatted: 'Preformatted', selectLink: 'Choose a link',
    unavailableLinks: 'Not available in this document',
    specialChars: 'Special characters',
    emoji: 'Emoji',
    emojiSearch: 'Search emoji and symbols',
    emojiSearchPlaceholder: 'Type to search…',
    emojiRecent: 'Recently used',
    emojiClear: 'Clear',
    emojiNoResults: 'No matches',
    matchOne: '{n} match',
    emojiAll: 'All', emojiFaces: 'Faces', emojiHands: 'Hands', emojiNature: 'Nature',
    emojiFood: 'Food', emojiObjects: 'Objects', emojiSymbols: 'Symbols',
    emojiCategories: 'Categories', emojiRemoved: '{name} removed', emojiCleared: 'Recent characters cleared',
    emojiTone: 'Skin tone',
    emojiToneDefault: 'Default',
    emojiToneLight: 'Light',
    emojiToneMediumLight: 'Medium-light',
    emojiToneMedium: 'Medium',
    emojiToneMediumDark: 'Medium-dark',
    emojiToneDark: 'Dark',
    justifyAlign: 'Justify',
    printBlocked: 'Pop-up blocked. Allow pop-ups to print.',
    autosaveFailed: 'Autosave failed',
    draftFound: 'Unsaved draft',
    draftRestore: 'Restore',
    draftDiscard: 'Discard',
    draftRestored: 'Draft restored',
    draftDiscarded: 'Draft discarded',
    draftTooLarge: 'Draft not saved: the document is larger than the draft limit. Save your work to keep it.',
    draftStorageFull: 'Draft not saved: browser storage is full. Save your work to keep it.',
    draftOtherTab: 'Another tab saved a draft for this document. Saving here will replace it.',
    sub: 'Subscript',
    sup: 'Superscript',
    codeBlock: 'Code block',
    fullscreen: 'Fullscreen',
    print: 'Print',
    hr: 'Horizontal rule',
    justify: 'Justify',
    readOnly: 'Read-only'
  };

  var DEFAULT_FONTS = [
    { name: 'System UI', family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { name: 'Arial', family: 'Arial, Helvetica, sans-serif' },
    { name: 'Georgia', family: 'Georgia, "Times New Roman", serif' },
    { name: 'Times New Roman', family: '"Times New Roman", Times, serif' },
    { name: 'Courier New', family: '"Courier New", Courier, monospace' },
    { name: 'Verdana', family: 'Verdana, Geneva, sans-serif' },
    { name: 'Monospace', family: 'ui-monospace, Menlo, Consolas, monospace' }
  ];

  var DEFAULT_OPTIONS = {
    id: null,
    lang: 'en',                 // loads <langPath><lang>.json
    langPath: 'lang/',
    direction: null,            // null follows lang (rtl for ar, he, fa, ur, ...); or 'ltr' | 'rtl' | 'auto'
    strings: null,              // inline string overrides {key: text}
    theme: 'light',             // 'light' | 'dark' | 'hc' (high contrast) | 'custom' | 'auto' (follows data-theme on <body>, or the system colour scheme when absent)
    styles: null,              // CSS variables for the custom theme, e.g. {'--aurora-accent': '#0a0'}
    placement: 'top',           // toolbar: 'top' | 'bottom' | 'left' | 'right'
    autoHideToolbar: false,     // hide the toolbar until the editor is focused or hovered; a pin button keeps it open
    sideToolbar: 'expanded',    // left or right toolbar only: 'expanded' shows every button beside the text; 'collapsed' shows a narrow rail with a Tools button that opens the full toolbar as a panel over the page
    ribbon: false,             // true, or {tabs, quickAccess, minimized}: Office-style tabbed toolbar. Requires placement: 'top'; takes precedence over toolbarMenus and toolbarStyle.
    toolbar: null,              // null: every command in its built-in order. An array of command names, with nested arrays as groups: [['save'], ['bold', 'italic']] separates the groups with a divider.
    toolbarMenus: false,        // group related commands under dropdowns: Insert, Review, View, More. Off: a flat bar of every command. Ignored when toolbar is an array.
    toolbarOverflow: 'auto',    // 'auto' folds trailing flat-bar commands into a More menu when the bar would wrap too far; 'wrap' never folds.
    selectionToolbar: true,     // a small floating format bar above a text selection, on a touch or a fine pointer
    contextualTools: true,      // a small table/link bar above the caret while it is inside one
    persistUI: false,           // remember the active ribbon tab, minimized state, pinned toolbar and toolbar layout per editor id
    charStoragePrefix: 'auroradocs', // prefix for the emoji skin-tone and recent-character storage keys; '' or false keeps them in memory only
    mobileToolbar: 'top',       // 'top' | 'bottom' | 'auto': on phones, auto moves the toolbar below the text
    touchSelection: true,       // on a coarse pointer, a floating Format action above a selection opens the context menu as a bottom sheet
    toasts: false,              // true, or { position: 'bottom-right', max: 4, timeOut: 4000 }: notify() messages appear as corner toasts (the Toastr style) instead of the status bar
    toolbarStyle: 'icons',      // with toolbarMenus: 'icons' shows each menu as an icon button; 'text' shows a text menu row (underlined access key, Alt+key opens it).
    locked: false,              // view only: no editing, no toolbar (it cannot be shown), and the context menu offers only print and fullscreen. Set at init or with setLocked().
    features: {},               // feature toggles, e.g. {strike: false, video: false}. Default: all on.
    shortcuts: { enabled: true, keys: {} }, // keys overrides, e.g. {bold: 'Mod+Alt+B'}
    colors: ['#000000', '#434343', '#666666', '#999999', '#ffffff', '#e11d48', '#f97316', '#eab308',
      '#22c55e', '#0ea5e9', '#6366f1', '#a855f7', '#fbcfe8', '#fef08a', '#bbf7d0', '#bae6fd'],
    fonts: DEFAULT_FONTS,
    externalFonts: [],         // [{ name, family, href }]: extra fonts added to the menu, loaded from href (a stylesheet URL, e.g. Google Fonts)
    fontSizes: [10, 12, 14, 16, 18, 24, 32],
    fontUnits: ['px', 'pt', 'em', 'rem', '%'],
    blockTypes: ['p', 'h1', 'h2', 'h3', 'blockquote', 'pre'],
    classes: [],                // used by the context-menu class plugin
    links: [],                  // [{label, url}] shown in the link modal dropdown
    markupLinkTypes: null,      // per-profile link types, e.g. { email: ['web', 'email'] }; null keeps the built-in policy
    autolink: true,             // turn a pasted or typed URL, email address or phone number into a typed link
    icons: {},
    iconPath: 'icons/',
    // The generated sprite is one request for the whole set; false asks for one file per icon, and a
    // URL points somewhere else. A sprite missing icons falls back to their own files.
    iconSprite: null,
    // ready() waits at most this long for the first bar's icons, then fills them in when they land.
    iconPreloadMs: 2000,
    // Warm the icons of commands the current bar does not draw, when the page is idle.
    iconPrefetch: true,
    iconPrefetchMax: 24,
    placeholder: '',
    label: null,               // accessible name for this editor's group; defaults to the container's aria-label/aria-labelledby
    initOnVisible: false,      // create(): build this editor when it first scrolls into view instead of immediately
    minHeight: '200px',
    maxHeight: null,           // set to scroll the editing area, e.g. '60vh'
    initialContent: null,      // overrides the container's HTML
    markup: 'html',             // 'html' (rich HTML), 'plain' (text only: formatting commands are off and the output is one <p> per line) or 'email' (newsletter HTML: inline styles only, no picture, video, audio or iframe; a removed player becomes a link to its URL, or its poster image linked there). Change at run time with setMarkup().
    sanitize: {},              // overrides for the sanitiser whitelist (see aurora-sanitize.js)
    warnSanitizeLoss: false,   // opt-in: report content the sanitiser drops on load, save and sanitize()
    codeView: { codeMirror: false, codeMirrorSrc: null, codeMirrorCss: null, mode: 'htmlmixed' },
    // submitBy: 'ajax' posts to url with fetch; 'button' fills field and submits the enclosing form instead.
    save: { url: null, method: 'POST', field: 'content', markupField: null, data: null, dataField: 'data', submitBy: 'ajax', onSave: null, headers: null, etag: null, onConflict: null, ifNoneMatch: null, conflict: null, conflictUrl: null, crossTab: false, signal: null },
    autosave: null,            // null: off. { interval: ms } saves changed content every interval
    print: null,               // null: browser defaults. { pageSize, margin, header, footer, pageNumbers, pageNumberFormat, pageNumberStart, firstPage, evenPage, author, title } for print and print preview
    title: null,               // document title used by print headers/bookmarks; falls back to options.id
    drafts: null,              // null: off. true or { storage: 'local'|'session', key, interval, restore: 'prompt'|'auto'|false } keeps a local copy so a reload can recover unsaved work
    dialog: {                   // dialog animation: fade | zoom | slide-up | slide-down | slide-left | slide-right | flip | drop | none
      engine: 'auto',          // 'auto' (AuroraBox when it is loaded), 'aurorabox' or 'native'
      formStyles: 'host',      // 'host': the page's form CSS styles dialog fields; 'editor': keep the editor's own skin
      openTransition: 'fade-zoom',
      closeTransition: 'fade-zoom',
      duration: 180            // ms for the open animation; the close uses the same value
    },
    fileManager: { url: null, options: {} },  // AuroraFM: endpoint and options passed through to it
    // Built-in text and image tools. Every editor gets them; each can be turned off here.
    search: { enabled: true },                          // find and replace: Mod+F and Mod+H
    smartTypography: false,                             // opt-in curly quotes, dashes and ellipsis while typing
    wordcount: { enabled: true, chars: true, selection: true, onCount: null },
    imageResize: { enabled: true, minSize: 24, step: 15 },
    imageSlots: { enabled: true, onPick: null },
    altPrompt: { enabled: true, fileName: true },
    history: 100,
    contextMenu: true,
    warnUnsaved: false,
    confirmMarkup: false,      // ask before a setMarkup() switch that discards formatting
    onMarkupChange: null,      // function(change, editor): return false to cancel the switch
    plugins: [],               // registered names or plugin objects
    pluginOptions: {},         // {mention: {users: [...]}}
    onReady: null, onChange: null, onSave: null, onFocus: null, onBlur: null
  };

  var FEATURE_DEFAULTS = {
    bold: true, italic: true, underline: true, strike: true, clear: true,
    blockType: true, font: true, fontSize: true, foreColor: true, backColor: true,
    alignLeft: false, alignCenter: false, alignRight: false, // covered by the justify dropdown
    ul: true, ol: true, indent: true, outdent: true,
    table: true, image: true, link: true, video: true, audio: true,
    undo: true, redo: true, code: true, save: true, help: true, about: true,
    sub: true, sup: true, hr: true, codeBlock: true, quote: true, justify: true,
    fullscreen: true, print: true, readOnly: true, emoji: true, search: true,
    textCase: true, spacing: true, listStyle: true, dateTime: true,
    tableSortAsc: true, tableSortDesc: true
  };

  /* ---------- markup profiles ---------- */

  // `markup` names the document language the editor works in. It is not a viewer mode: it decides
  // which commands the toolbar offers and how getHTML() writes the document out.
  //   'html'  rich HTML, the default and the editor's native format
  //   'plain' plain text: formatting commands are off and the document is text in <p> elements
  //   'email' HTML a newsletter can carry: inline styles only, nothing a client refuses to render
  var MARKUP_MODES = ['html', 'plain', 'email'];

  // A link is one of the HTML link kinds the dialog offers. The kind decides which scheme a written
  // value gets and how it is checked before it reaches an <a href>; the sanitiser then allows only
  // the schemes below, so a hand-written javascript: link never survives either path.
  var LINK_TYPES = ['web', 'email', 'tel', 'sms'];
  // Which link kinds each document profile can carry. Email drops SMS because most clients do not
  // support an sms: body, and plain text has no links at all. A host can widen one profile with
  // options.markupLinkTypes; the sanitiser still allows only the four schemes.
  var MARKUP_LINK_TYPES = {
    html: ['web', 'email', 'tel', 'sms'],
    email: ['web', 'email'],
    plain: []
  };

  function cleanLinkValue(value) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F]+/g, '').trim();
  }

  /** The scheme family of a stored href, for preselecting the link dialog's type. */
  function linkTypeOf(href) {
    var v = cleanLinkValue(href);
    if (/^mailto:/i.test(v)) return 'email';
    if (/^tel:/i.test(v)) return 'tel';
    if (/^sms:/i.test(v)) return 'sms';
    return 'web';
  }

  /**
   * Turns what a writer typed into a safe href of `type`, or null when it cannot be one. A web
   * value without a scheme gets https://; email, phone and SMS values accept their own scheme and
   * lose it so the dialog can show the bare address or number. Every result is one the sanitiser
   * keeps, so the dialog and a pasted document agree about what a link may be.
   */
  function normalizeLink(type, value, markup, overrides) {
    var kind = LINK_TYPES.indexOf(type) >= 0 ? type : 'web';
    if (markup && linkTypesFor(markup, overrides).indexOf(kind) < 0) return null;
    var v = cleanLinkValue(value);
    if (!v) return null;
    if (kind === 'email') {
      v = v.replace(/^mailto:/i, '');
      var at = v.indexOf('?');
      var address = at < 0 ? v : v.slice(0, at);
      var query = at < 0 ? '' : v.slice(at + 1);
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) return null;
      if (query && /[\r\n]/.test(query)) return null;
      return 'mailto:' + address + (query ? '?' + query : '');
    }
    if (kind === 'tel' || kind === 'sms') {
      var prefix = kind === 'tel' ? /^tel:/i : /^sms:/i;
      v = v.replace(prefix, '');
      var q = v.indexOf('?');
      var number = q < 0 ? v : v.slice(0, q);
      var extra = q < 0 ? '' : v.slice(q + 1);
      if (!/^[+()\d.\-\s]+$/.test(number)) return null;
      if (number.replace(/\D/g, '').length < 3 || number.replace(/\D/g, '').length > 15) return null;
      if (extra && (kind === 'tel' || !/^body=[^&\r\n]*$/i.test(extra))) return null;
      return kind + ':' + number.replace(/\s+/g, '') + (extra ? '?' + extra : '');
    }
    if (/^(?:javascript|vbscript|data|file|blob):/i.test(v)) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:/i.test(v)) return null;
    if (!/^https?:\/\//i.test(v) && !/^[\/#.?]/.test(v)) v = 'https://' + v;
    return v;
  }

  /** The link types a profile can carry; an unknown profile gets the rich-HTML set. */
  function linkTypesFor(markup, overrides) {
    var mode = normalizeMarkup(markup);
    var custom = overrides && overrides[mode];
    // A malformed override must not make every link unusable: a non-array falls back to the
    // profile's policy. An empty array is intentional and means the host allows no link types.
    var list = Array.isArray(custom) ? custom : (MARKUP_LINK_TYPES[mode] || MARKUP_LINK_TYPES.html);
    var out = [];
    list.forEach(function (type) {
      if (LINK_TYPES.indexOf(type) >= 0 && out.indexOf(type) < 0) out.push(type);
    });
    return out;
  }

  /**
   * Finds a typed link in plain text, for autolinking pasted or typed values. Returns
   * `{ type, href, text }` or null. A bare number is a telephone link; an address is email; a
   * scheme or a host name is web. SMS is only recognised from an explicit sms: scheme.
   */
  function detectLink(text) {
    var v = cleanLinkValue(text);
    if (!v || /[\r\n]/.test(v)) return null;
    if (/^sms:/i.test(v)) {
      var sms = normalizeLink('sms', v);
      return sms ? { type: 'sms', href: sms, text: v } : null;
    }
    if (/^mailto:/i.test(v) || /^[^@<>\s]+@[^@<>\s]+\.[^@<>\s]+$/.test(v)) {
      var email = normalizeLink('email', v);
      return email ? { type: 'email', href: email, text: v.replace(/^mailto:/i, '') } : null;
    }
    if (/^tel:/i.test(v) || (/^\+?[\d().\-\s]{7,}$/.test(v) && !/^\d{4}-\d{2}-\d{2}$/.test(v))) {
      var tel = normalizeLink('tel', v);
      return tel ? { type: 'tel', href: tel, text: v.replace(/^tel:/i, '') } : null;
    }
    if (/^(?:https?:\/\/|www\.)/i.test(v) || /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:[/:?#]|$)/.test(v)) {
      // A bare host has no scheme to tell a domain from prose. Reject capitals and malformed
      // labels so a typed sentence fragment such as "length.Typing" is not linked; an explicit
      // http(s):// or www. address keeps the browser's own host validation.
      if (!/^(?:https?:\/\/|www\.)/i.test(v)) {
        if (/[A-Z]/.test(v)) return null;
        if (/^\.|\.$|\.\.|^[0-9.]+$/.test(v)) return null;
      }
      var web = normalizeLink('web', v);
      if (!web) return null;
      if (!/^(?:https?:\/\/|www\.)/i.test(v)) {
        try {
          var host = new URL(web).hostname;
          if (!host || host.indexOf('.') < 0 || /^\.|\.$/.test(host)) return null;
        } catch (err) { return null; }
      }
      return { type: 'web', href: web, text: v };
    }
    return null;
  }

  // Interface languages written right to left. A base tag such as ar-EG or he-IL matches too.
  var RTL_LANGS = { ar: 1, he: 1, fa: 1, ur: 1, yi: 1, ps: 1, sd: 1, ug: 1, dv: 1, ckb: 1, ks: 1 };

  /** 'rtl' for a right-to-left interface language, otherwise 'ltr'. */
  function languageDirection(lang) {
    var base = String(lang == null ? '' : lang).toLowerCase().replace(/_/g, '-').split('-')[0];
    return RTL_LANGS[base] ? 'rtl' : 'ltr';
  }

  /** An explicit direction option, or null when the host lets the language decide. */
  function optionDirection(value) {
    var v = value === null || value === undefined ? '' : String(value).toLowerCase().trim();
    return v === 'ltr' || v === 'rtl' || v === 'auto' ? v : null;
  }

  /** Unknown or missing values are the default, so an upgrade cannot silently change a host. */
  function normalizeMarkup(value) {
    var v = value === null || value === undefined ? '' : String(value).trim().toLowerCase();
    return MARKUP_MODES.indexOf(v) >= 0 ? v : 'html';
  }

  // Commands each profile turns off before the toolbar is built. options.features is merged after,
  // so a host can turn one back on (`markup: 'email', features: { video: true }`).
  var MARKUP_OFF = {
    html: [],
    plain: ['bold', 'italic', 'underline', 'strike', 'sub', 'sup', 'blockType', 'font', 'fontSize',
      'foreColor', 'backColor', 'clear', 'alignLeft', 'alignCenter', 'alignRight', 'justify',
      'ul', 'ol', 'indent', 'outdent', 'table', 'image', 'link', 'video', 'audio', 'codeBlock',
      'quote', 'hr', 'pageBreak', 'code'],
    email: ['video', 'audio', 'pageBreak']
  };

  // Commands plain text keeps: the file, history, find and view actions. A command registered later
  // (a plugin's) opts in with its own `plainSafe: true`. docs/OPTIONS.md lists both, and
  // test/docs-markup-lists.mjs keeps the documentation and these tables in step.
  var PLAIN_SAFE = ['save', 'undo', 'redo', 'search', 'print', 'readOnly', 'fullscreen',
    'commandPalette', 'help', 'about', 'customizeToolbar', 'customizeRibbon'];

  function markupFeatures(mode) {
    var out = {};
    (MARKUP_OFF[mode] || []).forEach(function (name) { out[name] = false; });
    return out;
  }

  // Block elements that separate lines in the plain-text document.
  var PLAIN_BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|FIGURE|FIGCAPTION|CAPTION|SECTION|ARTICLE|HEADER|FOOTER|ADDRESS|SUMMARY|DETAILS)$/;
  var MARKUP_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

  function escapeMarkup(text) {
    return String(text).replace(/[&<>]/g, function (c) { return MARKUP_ESCAPES[c]; });
  }

  /** The text of an HTML string, with a newline at every block boundary and every <br>. */
  function plainTextFrom(html, doc) {
    var tpl = (doc || document).createElement('template');
    AuroraDocs.setHTML(tpl, String(html == null ? '' : html));
    var out = '';
    (function walk(node) {
      for (var child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 3) { out += child.nodeValue; continue; }
        if (child.nodeType !== 1) continue;
        if (child.nodeName === 'BR') { out += '\n'; continue; }
        var block = PLAIN_BLOCK.test(child.nodeName);
        if (block) out += '\n';
        walk(child);
        if (block) out += '\n';
      }
    })(tpl.content);
    return out;
  }

  /** Plain text as the document: one <p> per non-empty line, nothing else. */
  function plainMarkup(html, doc) {
    return plainTextFrom(html, doc).replace(/\u200B/g, '').split('\n').map(function (line) {
      return line.replace(/[ \t\u00A0]+/g, ' ').trim();
    }).filter(function (line) { return line; }).map(function (line) {
      return '<p>' + escapeMarkup(line) + '</p>';
    }).join('');
  }

  // Properties an email client keeps in a style attribute. Everything else is layout the editor
  // uses while editing (transform, position, display, float) and would be dropped by the client.
  var EMAIL_STYLES = ['color', 'background-color', 'font-family', 'font-size', 'font-weight',
    'font-style', 'text-decoration', 'text-align', 'line-height', 'letter-spacing', 'word-spacing',
    'text-indent', 'width', 'height', 'max-width',
    'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom', 'padding',
    'padding-left', 'padding-right', 'padding-top', 'padding-bottom', 'border', 'border-collapse',
    'border-spacing', 'border-radius', 'vertical-align', 'white-space'];

  function emailStyle(css) {
    return String(css || '').split(';').map(function (decl) {
      var at = decl.indexOf(':');
      if (at < 0) return '';
      var prop = decl.slice(0, at).trim().toLowerCase();
      var value = decl.slice(at + 1).trim();
      if (!value || EMAIL_STYLES.indexOf(prop) < 0) return '';
      if (/var\s*\(/i.test(value)) return '';      // a custom property never resolves in an email
      return prop + ': ' + value;
    }).filter(Boolean).join('; ');
  }

  /**
   * An address a newsletter can follow. A relative path would resolve against the inbox, not the
   * site, so it is made absolute against the page the markup is written from.
   */
  function emailAbsolute(url, doc) {
    var raw = String(url || '').trim();
    if (!raw) return '';
    try { return new URL(raw, (doc || document).baseURI || 'about:blank').href; }
    catch (e) { return raw; }
  }

  /**
   * What stands in for a player the email cannot carry: a link to the address it played, or its
   * poster frame as an image inside that link. Null when the element has no address at all.
   */
  function emailEmbedFallback(el, doc) {
    var d = doc || document;
    var src = el.getAttribute('src') || el.getAttribute('data-src') || el.getAttribute('data');
    if (!src) {
      var source = el.querySelector('source[src]');
      if (source) src = source.getAttribute('src');
    }
    src = emailAbsolute(src, d);
    if (!src) return null;
    var a = d.createElement('a');
    a.setAttribute('href', src);
    var label = el.getAttribute('title') || el.getAttribute('aria-label') || '';
    var poster = el.nodeName === 'VIDEO' ? emailAbsolute(el.getAttribute('poster'), d) : '';
    if (poster) {
      var img = d.createElement('img');
      img.setAttribute('src', poster);
      img.setAttribute('alt', label);
      img.setAttribute('style', 'max-width: 100%; border: 0;');
      a.appendChild(img);
    } else {
      a.textContent = label || src;
    }
    return a;
  }

  /**
   * HTML a newsletter can carry: no <picture>, <video>, <audio> or iframe, no classes or ids (an
   * email client strips the stylesheet that would define them), and only the inline style
   * properties that survive the common clients. Tables, links, images and text stay as they are.
   * A removed player is replaced by a link to what it held, so the clip stays reachable.
   */
  function emailMarkup(html, doc) {
    var d = doc || document;
    var tpl = d.createElement('template');
    AuroraDocs.setHTML(tpl, String(html == null ? '' : html));
    // The fragment becomes a div: a DocumentFragment has no innerHTML to read back.
    var content = d.createElement('div');
    content.appendChild(tpl.content);
    // A <picture> is a browser feature; the email keeps the <img> it falls back to.
    Array.prototype.forEach.call(content.querySelectorAll('picture'), function (pic) {
      var img = pic.querySelector('img');
      if (img) pic.parentNode.replaceChild(img, pic);
      else if (pic.parentNode) pic.parentNode.removeChild(pic);
    });
    Array.prototype.forEach.call(content.querySelectorAll('video, audio, iframe, object, embed'), function (el) {
      if (!el.parentNode) return;               // already went with an outer element
      var link = emailEmbedFallback(el, d);
      if (link) el.parentNode.replaceChild(link, el);
      else el.parentNode.removeChild(el);       // no address to point at
    });
    // An inbox has no form handling. Control and choice text is kept where it reads as content,
    // but the controls and the form/fieldset wrappers go; a saved newsletter cannot post anywhere.
    Array.prototype.forEach.call(content.querySelectorAll('input, select, textarea, button, option, optgroup, datalist, output'), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    Array.prototype.forEach.call(content.querySelectorAll('form, fieldset, legend, label'), function (el) {
      if (el.parentNode) AuroraDocs.unwrap(el);
    });
    // A link kind the email profile cannot carry loses its anchor but keeps its words. This is the
    // same policy the dialog and the linter use, so an sms: or tel: link cannot slip through
    // formatMarkup() just because it was typed before the profile changed.
    var emailLinkTypes = linkTypesFor('email');
    Array.prototype.forEach.call(content.querySelectorAll('a[href]'), function (a) {
      var type = linkTypeOf(a.getAttribute('href'));
      if (emailLinkTypes.indexOf(type) < 0) AuroraDocs.unwrap(a);
    });
    // An inbox has no site origin: a relative picture or link would resolve against the mail
    // client, so both are made absolute against the page the markup is written from.
    Array.prototype.forEach.call(content.querySelectorAll('a[href], img[src]'), function (el) {
      var attr = el.nodeName === 'IMG' ? 'src' : 'href';
      var value = el.getAttribute(attr) || '';
      if (value && !/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(value)) {
        el.setAttribute(attr, emailAbsolute(value, d));
      }
    });
    // A caption is styled by the editor's stylesheet, which an email has no access to.
    Array.prototype.forEach.call(content.querySelectorAll('figcaption'), function (cap) {
      var p = d.createElement('p');
      p.setAttribute('style', 'margin: 4px 0 0; font-size: 13px; color: #555555;');
      while (cap.firstChild) p.appendChild(cap.firstChild);
      if (cap.parentNode) cap.parentNode.replaceChild(p, cap);
    });
    Array.prototype.forEach.call(content.querySelectorAll('*'), function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        if (name === 'style') {
          var style = emailStyle(attr.value);
          if (style) el.setAttribute('style', style); else el.removeAttribute('style');
        } else if (name === 'srcset' || name === 'sizes' || name === 'loading' || name === 'decoding'
          || name === 'class' || name === 'id' || name.indexOf('data-') === 0) {
          el.removeAttribute(attr.name);
        }
      });
      if (el.nodeName === 'IMG') {
        // Outlook sizes an image from the attribute, not from the style alone.
        var style = el.getAttribute('style') || '';
        var w = /(?:^|;)\s*width\s*:\s*(\d+)px/i.exec(style);
        var h = /(?:^|;)\s*height\s*:\s*(\d+)px/i.exec(style);
        if (w && !el.getAttribute('width')) el.setAttribute('width', w[1]);
        if (h && !el.getAttribute('height')) el.setAttribute('height', h[1]);
      }
    });
    return content.innerHTML;
  }

  /** True where the browser enforces a text-only editing surface by itself. */
  var plainTextOnly = null;
  function supportsPlainTextOnly() {
    if (plainTextOnly === null) {
      var probe = document.createElement('div');
      probe.setAttribute('contenteditable', 'plaintext-only');
      plainTextOnly = probe.contentEditable === 'plaintext-only';
    }
    return plainTextOnly;
  }

  /* ---------- small helpers ---------- */

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Node);
  }

  function merge(base, extra) {
    var out = {};
    Object.keys(base).forEach(function (k) {
      out[k] = Array.isArray(base[k]) ? base[k].slice()
        : isPlainObject(base[k]) ? merge(base[k], {}) : base[k];
    });
    if (isPlainObject(extra)) {
      Object.keys(extra).forEach(function (k) {
        if (isPlainObject(extra[k]) && isPlainObject(out[k])) out[k] = merge(out[k], extra[k]);
        else if (Array.isArray(extra[k])) out[k] = extra[k].slice();
        else out[k] = extra[k];
      });
    }
    return out;
  }

  // make('div', {class: 'x', '@click': fn, text: 'hi', style: {...}}, [children])
  function make(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k === 'style' && isPlainObject(v)) {
          // Style keys may be camelCase (maxHeight) or CSS names (max-height). setProperty only
          // takes the CSS form, so convert, or the camelCase declarations are silently dropped.
          Object.keys(v).forEach(function (p) {
            var name = p.indexOf('-') === -1 && /[A-Z]/.test(p) ? p.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }) : p;
            node.style.setProperty(name, v[p]);
          });
        } else if (k.charAt(0) === '@') node.addEventListener(k.slice(1), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function isBlockTag(name) {
    return /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|FIGURE|HR)$/.test(name);
  }

  function unwrap(el) {
    var parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }

  /* ---------- the class ---------- */

  function AuroraDocs(target, options) {
    if (!(this instanceof AuroraDocs)) throw new TypeError('Use new AuroraDocs(target, options)');
    this.container = typeof target === 'string' ? firstMatch(target, 'new AuroraDocs') : target;
    if (!this.container || this.container.nodeType !== 1) {
      throw new Error('AuroraDocs: container element not found');
    }
    this.uid = ++instanceCounter;
    this.ns = 'aurora-' + this.uid;
    this._hostEl = this.container;
    // A <textarea> is the usual way a form hands its stored HTML to a rich editor, but it cannot
    // host editable elements. Mount the editor beside it, seed it from the textarea's value and
    // keep the textarea (hidden) as the form's field, so a plain submit still posts the document.
    this._mountTextarea = this.container.nodeName === 'TEXTAREA' ? this.container : null;
    if (this._mountTextarea) {
      var mountHost = document.createElement('div');
      this._taDisplay = this._mountTextarea.style.display;
      if (this._mountTextarea.parentNode) this._mountTextarea.parentNode.insertBefore(mountHost, this._mountTextarea);
      mountHost.appendChild(this._mountTextarea);
      this._mountTextarea.hidden = true;
      this._mountTextarea.style.display = 'none';
      this.container = mountHost;
    }
    // A stable name for this editor's container, before options.id defaults to the instance name.
    // Draft storage keys off it, so a reload finds the same editor even though uid restarts at 1.
    this._hostId = (this._mountTextarea || this.container).id || '';
    // A host with no id may still name its draft explicitly, and otherwise gets a key from where
    // it sits in the page. The instance counter is the last resort: it shifts when an editor is
    // created conditionally, which would hide the draft written by the previous load.
    this._draftId = (options && options.id)
      || (this._mountTextarea || this.container).getAttribute('data-draft-id')
      || this._hostId || hostPathKey(this._mountTextarea || this.container) || this.ns;
    this.version = VERSION;
    var explicitMarkup = options && options.markup;
    this.options = merge(DEFAULT_OPTIONS, options || {});
    // A saved document can carry its profile on the host. An explicit option still wins; without
    // one, data-markup is what stops an email or plain document reopening as rich HTML.
    if (!explicitMarkup) {
      var hostMarkup = this._mountTextarea || this.container;
      var savedMarkup = hostMarkup.getAttribute && hostMarkup.getAttribute('data-markup');
      if (savedMarkup) this.options.markup = savedMarkup;
    }
    this.options.id = this.options.id || this.ns;
    this.options.markup = normalizeMarkup(this.options.markup);
    this.markup = this.options.markup;
    // The profile's defaults first, then the host's own features: an explicit flag still wins.
    this.features = merge(merge(FEATURE_DEFAULTS, markupFeatures(this.markup)), this.options.features);
    this.commands = new Map();
    this.mode = 'wysiwyg';
    this.plugins = {};
    this._pluginApi = Object.create(null);
    this._pluginCommands = Object.create(null);
    this._pluginSkipped = Object.create(null);
    this._listeners = Object.create(null);
    this._strings = {};
    this._icons = Object.create(null);
    this._history = [];
    this._historyIndex = -1;
    this._savedRange = null;
    this._savedHTML = null;
    this._dirty = false;
    this._pasteHandlers = [];
    this._contextHooks = [];
    this._extraKeys = [];
    this._data = Object.create(null);
    this._openPopover = null;
    this._openMenu = null;
    this._modals = [];
    this._destroyed = false;
    this._ready = false;
    this._tableAnchor = null;
    this._toolbarCustom = null;
    this._saveState = 'idle';
    this._saveETag = (this.options.save && this.options.save.etag) || null;
    // Saves are single-flight per editor: a second save of the same HTML joins the first, and a
    // save of newer HTML waits for it so responses cannot arrive out of order and rewind the ETag.
    this._saveInFlight = null;
    this._saveTail = Promise.resolve();
    this._saveControllers = [];
    this._saveConflictPanel = null;
    this._saveChannel = null;
    this._sourceAdapter = null;
    this._dirtyTimer = null;
    registerEditor(this);
  }

  AuroraDocs.VERSION = VERSION;
  AuroraDocs.DEFAULT_OPTIONS = DEFAULT_OPTIONS;
  // icons/inline.js, if the page loaded one: it may have assigned this after loading (the map is
  // self-registering) or queued it on the global before the core (adopted here).
  AuroraDocs.inlineIcons = (global && global.__auroraInlineIcons) || AuroraDocs.inlineIcons || null;
  AuroraDocs.MARKUP_MODES = MARKUP_MODES.slice();
  AuroraDocs.LINK_TYPES = LINK_TYPES.slice();
  /** A safe href of `type` ('web', 'email', 'tel', 'sms'), or null when the value is not one. */
  AuroraDocs.normalizeLink = normalizeLink;
  /** The type a stored href belongs to, for preselecting the link dialog. */
  AuroraDocs.linkTypeOf = linkTypeOf;
  /** The link types a markup profile can carry; host overrides may be passed as the second value. */
  AuroraDocs.linkTypesFor = linkTypesFor;
  /** A typed link found in plain text, or null. Used by paste and typing autolink. */
  AuroraDocs.detectLink = detectLink;

  /**
   * Writes stored HTML in one of the markup profiles without an editor: the same pipeline
   * `getHTML()` uses. 'plain' returns one <p> per line of text, 'email' newsletter-safe markup
   * (with relative media addresses resolved against the page), and anything else the sanitised
   * rich HTML. Uses the default sanitiser, so a host's own `sanitize` overrides do not apply.
   */
  AuroraDocs.formatMarkup = function (html, markup, opts) {
    if (typeof AuroraDocs.sanitize !== 'function') {
      throw new Error('AuroraDocs.formatMarkup: load js/aurora-sanitize.js first');
    }
    var mode = normalizeMarkup(markup);
    // Nodes and workers have no global document: a host can pass a DOM (jsdom, linkedom) instead.
    var doc = (opts && opts.document) || null;
    var clean = AuroraDocs.sanitize(html == null ? '' : String(html), null, doc);
    if (mode === 'plain') return plainMarkup(clean, doc);
    if (mode === 'email') return emailMarkup(clean, doc);
    return clean;
  };

  /**
   * Checks markup against the email profile's contract without rewriting it. Returns a list of
   * `{ code, detail }` issues (empty when the markup is ready for a newsletter): classes and ids,
   * responsive-picture attributes, players and embeds, data attributes, relative addresses and
   * inline declarations a mail client drops. `opts.document` lets a Node host pass a DOM.
   */
  AuroraDocs.lintEmailMarkup = function (html, opts) {
    if (typeof AuroraDocs.sanitize !== 'function') {
      throw new Error('AuroraDocs.lintEmailMarkup: load js/aurora-sanitize.js first');
    }
    var doc = (opts && opts.document) || global.document;
    if (!doc) throw new Error('AuroraDocs.lintEmailMarkup: pass { document } outside a browser');
    var tpl = doc.createElement('template');
    AuroraDocs.setHTML(tpl, AuroraDocs.sanitize(html == null ? '' : String(html), null, doc));
    var issues = [];
    var add = function (code, el, detail) {
      issues.push({ code: code, tag: el.nodeName.toLowerCase(), detail: detail || '' });
    };
    Array.prototype.forEach.call(tpl.content.querySelectorAll('[class]'), function (el) {
      add('class', el, el.getAttribute('class'));
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('[id]'), function (el) { add('id', el); });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('[srcset],[sizes]'), function (el) {
      add('responsive-picture', el);
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('picture,video,audio,iframe,object,embed'), function (el) {
      add('media', el);
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (el) {
      Array.prototype.forEach.call(el.attributes, function (attr) {
        if (/^data-/i.test(attr.name)) add('data-attribute', el, attr.name);
      });
      if (!el.hasAttribute('style')) return;
      var raw = el.getAttribute('style') || '';
      var declared = raw.split(';').filter(function (d) { return d.indexOf(':') > 0; }).length;
      var kept = emailStyle(raw);
      var keptCount = kept ? kept.split(';').length : 0;
      if (keptCount < declared) add('style', el, raw);
    });
    var absolute = function (value) {
      var v = cleanLinkValue(value);
      return !v || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(v);
    };
    var emailTypes = linkTypesFor('email');
    Array.prototype.forEach.call(tpl.content.querySelectorAll('a[href]'), function (el) {
      if (!absolute(el.getAttribute('href'))) add('relative-href', el, el.getAttribute('href'));
      var type = linkTypeOf(el.getAttribute('href'));
      if (emailTypes.indexOf(type) < 0) add('link-type', el, type);
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('img[src]'), function (el) {
      if (!absolute(el.getAttribute('src'))) add('relative-src', el, el.getAttribute('src'));
    });
    return issues;
  };
  AuroraDocs.ICON_NAMES = ICON_NAMES;

  /* ---------- themes ---------- */

  /** The custom theme variables that also style corner toast cards on <body>. */
  function toastStyleVars(styles) {
    var vars = {};
    if (!styles || typeof styles !== 'object') return vars;
    var toastPrefix = '--aurora-' + 'toast-';
    Object.keys(styles).forEach(function (k) {
      if (k === '--aurora-font' || k.indexOf(toastPrefix) === 0) vars[k] = String(styles[k]);
    });
    return vars;
  }

  /** Normalises a theme name. Unknown values fall back to light. */
  function normalizeTheme(value) {
    var v = value === null || value === undefined ? '' : String(value).trim().toLowerCase();
    if (v === 'dark' || v === 'dk') return 'dark';
    if (v === 'hc' || v === 'high-contrast') return 'hc';
    if (v === 'custom') return 'custom';
    return 'light';                 // '', 'light' and anything unknown
  }

  /** The page theme from data-theme on <body>; without it, the system colour scheme decides. */
  AuroraDocs.pageTheme = function () {
    var b = global.document && global.document.body;
    var attr = b ? b.getAttribute('data-theme') : '';
    if (attr !== null && attr !== undefined && String(attr).trim() !== '') return normalizePageAttr(attr);
    return global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };
  function normalizePageAttr(v) {
    v = v === null || v === undefined ? '' : String(v).trim().toLowerCase();
    if (v === 'dark' || v === 'dk') return 'dark';
    if (v === 'hc' || v === 'high-contrast') return 'hc';
    return 'light';                 // '', 'light' and anything unknown
  }

  /** The theme class currently on this editor's root ('light' | 'dark' | 'hc'; custom counts as light). */
  AuroraDocs.prototype.themeName = function () {
    var c = this.root && this.root.classList;
    if (!c) return 'light';
    if (c.contains('aurora-theme-hc')) return 'hc';
    if (c.contains('aurora-theme-dark')) return 'dark';
    return 'light';
  };

  /** Register a plugin once; every instance can then use it by name. */
  AuroraDocs.registerPlugin = function (plugin) {
    if (!plugin || !plugin.name || typeof plugin.init !== 'function') {
      throw new Error('AuroraDocs.registerPlugin: a plugin needs name and init()');
    }
    pluginRegistry[plugin.name] = plugin;
    return plugin;
  };
  AuroraDocs.getPlugin = function (name) { return pluginRegistry[name] || null; };

  /* ---------- live editors ---------- */

  // Host element -> editor. create() reads this so a second call never builds a second editor over
  // an existing one (whose toolbar would be swallowed as document content), and get() lets a page
  // reach an editor after create() has resolved with only the first one.
  var editorsByHost = typeof WeakMap === 'function' ? new WeakMap() : null;
  var liveEditors = typeof Set === 'function' ? new Set() : null;
  var lazyTargets = typeof Map === 'function' ? new Map() : null;
  var lazyObserver = null;

  function registerEditor(editor) {
    if (editorsByHost) {
      editorsByHost.set(editor._hostEl, editor);
      if (editor.container !== editor._hostEl) editorsByHost.set(editor.container, editor);
    }
    if (liveEditors) liveEditors.add(editor);
  }

  function unregisterEditor(editor) {
    if (editorsByHost) {
      if (editorsByHost.get(editor._hostEl) === editor) editorsByHost.delete(editor._hostEl);
      if (editorsByHost.get(editor.container) === editor) editorsByHost.delete(editor.container);
    }
    if (liveEditors) liveEditors.delete(editor);
  }

  function editorFor(target) {
    // get() with no argument is the editor built most recently, which is what a page that builds
    // editors one at a time usually means by "the current one".
    if (target === null || target === undefined) {
      return liveEditors && liveEditors.size ? Array.from(liveEditors).pop() : null;
    }
    if (typeof target === 'string') target = firstMatch(target, 'AuroraDocs.get');
    if (!target || target.nodeType !== 1) return null;
    return (editorsByHost && editorsByHost.get(target)) || null;
  }

  /**
   * The first element a selector names, warning once when it names several.
   *
   * The constructor and get() build or find one editor, so a class selector silently mounting only
   * its first match is a page-length bug that looks like a working page. create() and createAll()
   * take every match, and the warning says so.
   */
  var warnedMulti = Object.create(null);
  function firstMatch(selector, api) {
    var found = document.querySelectorAll(selector);
    if (found.length > 1 && !warnedMulti[api + ' ' + selector]) {
      warnedMulti[api + ' ' + selector] = true;
      var host = found[0];
      console.warn('AuroraDocs: "' + selector + '" matches ' + found.length + ' elements, and ' + api
        + ' uses only the first (<' + host.nodeName.toLowerCase() + (host.id ? '#' + host.id : '') + '>). '
        + 'Use AuroraDocs.create() or AuroraDocs.createAll() to mount every match.');
    }
    return found[0] || null;
  }

  /**
   * A stable name for a host with no id: its tag names and positions from <body> down.
   *
   * Draft storage keys off it, so a class of containers keeps its drafts across a reload even
   * though the instance counter starts again at 1 and creation order may differ.
   */
  function hostPathKey(host) {
    var parts = [];
    var node = host;
    while (node && node.nodeType === 1 && parts.length < 40) {
      var index = 1;
      for (var sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
        if (sib.nodeName === node.nodeName) index++;
      }
      parts.unshift(node.nodeName.toLowerCase() + ':nth-of-type(' + index + ')');
      if (node === document.body || node === document.documentElement) break;
      node = node.parentNode;
    }
    return parts.length ? parts.join('>') : '';
  }

  function forgetLazy(editor) {
    if (lazyTargets && lazyTargets.get(editor._hostEl) === editor) {
      lazyTargets.delete(editor._hostEl);
      if (lazyObserver) lazyObserver.unobserve(editor._hostEl);
    }
  }

  // Build an editor the first time it is about to enter the viewport. create() only defers the
  // editors after the first, so its promise always has an editor to carry.
  function observeEditor(editor) {
    if (!lazyTargets || typeof IntersectionObserver !== 'function') {
      editor.init();
      return;
    }
    if (!lazyObserver) {
      lazyObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var pending = lazyTargets.get(entry.target);
          if (!pending) return;
          lazyTargets.delete(entry.target);
          lazyObserver.unobserve(entry.target);
          pending.init().catch(function (err) {
            console.error('AuroraDocs: could not initialise a deferred editor (' + (err && err.message) + ')');
          });
        });
      }, { rootMargin: '200px' });
    }
    lazyTargets.set(editor._hostEl, editor);
    lazyObserver.observe(editor._hostEl);
  }

  /**
   * The elements a create() target names: every match of a selector, or the elements in a list.
   *
   * Strings inside a list are selectors too, so `['#a', '.editors']` works. An element named twice
   * still gets one editor, and a target that names none is the same error the constructor raises.
   * A host inside another host is skipped: the outer editor's build moves its content into the
   * outer document, so a nested editor cannot work; the page is told which element was skipped.
   */
  var warnedReuse = typeof WeakSet === 'function' ? new WeakSet() : null;

  /** Tells a page once that options were passed for a host that already has an editor. */
  function warnReuse(host) {
    if (!warnedReuse || warnedReuse.has(host)) return;
    warnedReuse.add(host);
    console.warn('AuroraDocs.create: <' + host.nodeName.toLowerCase() +
      (host.id ? '#' + host.id : '') + '> already has an editor, so the options passed now are ignored. '
      + 'Configure the editor when it is created, or destroy() it first.');
  }

  // A host skipped for sitting inside another host is a fact about the page, not an event: a second
  // create() call over the same selector should not repeat it. firstMatch() and warnReuse() warn
  // once for the same reason.
  var warnedNested = typeof WeakSet === 'function' ? new WeakSet() : null;

  /** Tells a page once that a matched host sits inside another one. */
  function warnNested(host) {
    if (!warnedNested || warnedNested.has(host)) return;
    warnedNested.add(host);
    console.warn('AuroraDocs.create: <' + host.nodeName.toLowerCase() +
      (host.id ? '#' + host.id : '') + '> is inside another editor host and was skipped.');
  }

  function createHosts(target) {
    var hosts = [];
    (function add(item) {
      if (typeof item === 'string') {
        var found = document.querySelectorAll(item);
        if (!found.length) throw new Error('AuroraDocs: container element not found');
        Array.prototype.forEach.call(found, add);
      } else if (item && item.nodeType === 1) {
        if (hosts.indexOf(item) < 0) hosts.push(item);
      } else if (item && typeof item.length === 'number' && !item.nodeName) {
        Array.prototype.forEach.call(item, add);   // arrays, NodeLists and HTMLCollections
      } else {
        throw new Error('AuroraDocs: container element not found');
      }
    })(target);
    if (!hosts.length) throw new Error('AuroraDocs: container element not found');
    var outer = hosts.filter(function (host) {
      var nested = hosts.some(function (other) {
        return other !== host && other.contains(host);
      });
      if (nested) warnNested(host);
      return !nested;
    });
    if (!outer.length) throw new Error('AuroraDocs: container element not found');
    return outer;
  }

  /** The options for one host: the same object for all, an array by position, or a function. */
  function optionsFor(host, index, options) {
    if (typeof options === 'function') return options(host, index);
    if (Array.isArray(options)) return options[index];
    return options;
  }

  /**
   * Create and initialise an editor for every element the target names. Returns a Promise of the
   * first editor.
   *
   * `target` is a selector, an element, or an array or NodeList of elements. Every element a
   * selector matches, and every element in a list, gets its own editor, built in document order.
   * Elements that already have an editor are reused, never initialised twice; options passed for a
   * reused element are ignored, and create() warns once so the page can see why. `options` may be
   * one object for all of them, an array by position, or a function `(element, index)`.
   * With `initOnVisible`, the editors after the first are built when they scroll into view.
   * The promise carries the first editor: the return type stays one editor, so a page that needs
   * every instance reads them with AuroraDocs.get(element) or AuroraDocs.instances().
   */
  AuroraDocs.create = function (target, options) {
    return mount(target, options).then(function (editors) { return editors[0]; });
  };

  /**
   * Like create(), but resolves with every editor the call mounted or reused, in document order.
   *
   * The array is this call's editors only: it may hold editors built now and editors that were
   * already on those elements, so it is never a page-wide list. Use AuroraDocs.instances() for
   * every editor on the page, or create() when only the first one is wanted.
   */
  AuroraDocs.createAll = function (target, options) {
    return mount(target, options);
  };

  /** Builds or reuses one editor per host, initialises them, and resolves with the array. */
  function mount(target, options) {
    var hosts = createHosts(target);
    var created = [];
    var createdIds = Object.create(null);
    var editors = hosts.map(function (host, index) {
      var existing = editorFor(host);
      if (existing) {
        if (options !== undefined && options !== null) warnReuse(host);
        return existing;
      }
      var editor = new AuroraDocs(host, optionsFor(host, index, options));
      created.push(editor);
      createdIds[editor.uid] = true;
      return editor;
    });
    var eager = [];
    editors.forEach(function (editor, index) {
      // The first editor is always built now: the promise needs something to carry. The set is
      // keyed by uid so a page with many hosts does not scan the created list per editor.
      if (index > 0 && createdIds[editor.uid] && editor.options.initOnVisible) observeEditor(editor);
      else eager.push(editor);
    });
    return Promise.all(eager.map(function (editor) { return editor.init(); })).then(function () {
      return editors;
    }).catch(function (err) {
      // A failed create() leaves nothing behind: no half-built editors, no stale handles.
      created.forEach(function (editor) {
        try { editor.destroy(); } catch (ignored) {}
        unregisterEditor(editor);
      });
      throw err;
    });
  }

  /**
   * The editor mounted on an element (or on the first match of a selector), or null.
   *
   * This is how a page reaches the editors create() built beyond the first one.
   */
  AuroraDocs.get = function (target) { return editorFor(target); };

  /** Every editor still mounted on the page, in creation order. */
  AuroraDocs.instances = function () {
    return liveEditors ? Array.from(liveEditors) : [];
  };

  /** Destroys every mounted editor and returns how many there were. */
  AuroraDocs.destroyAll = function () {
    var all = AuroraDocs.instances();
    all.forEach(function (editor) { try { editor.destroy(); } catch (ignored) {} });
    return all.length;
  };

  /**
   * Renders stored HTML for reading: sanitised, styled, and without the editor.
   *
   *   AuroraDocs.render('#post', savedHtml);
   *   AuroraDocs.render(el, savedHtml, { className: 'prose', sanitize: { removeTags: ['iframe'] } });
   *
   * No icons, strings or plugins are loaded, so this works on a page that never creates an editor.
   * Returns the element it made. The target accepts a selector or an element.
   */
  AuroraDocs.render = function (target, html, options) {
    var o = options || {};
    var host = typeof target === 'string' ? document.querySelector(target) : target;
    if (!host) throw new Error('AuroraDocs.render: target not found');
    if (typeof AuroraDocs.sanitize !== 'function') throw new Error('AuroraDocs.render: load js/aurora-sanitize.js first');
    var el = document.createElement('div');
    el.className = 'aurora-render' + (o.className ? ' ' + o.className : '');
    if (o.id) el.id = o.id;
    el.setAttribute('data-aurora-render', '');
    var mode = normalizeMarkup(o.markup);
    el.setAttribute('data-markup', mode);
    var clean = AuroraDocs.sanitize(html == null ? '' : String(html), o.sanitize);
    // Format the already-sanitised HTML directly, so render()'s own sanitize overrides still apply.
    AuroraDocs.setHTML(el, mode === 'plain' ? plainMarkup(clean) : mode === 'email' ? emailMarkup(clean) : clean);
    host.appendChild(el);
    return el;
  };

  /* ---------- lifecycle ---------- */

  AuroraDocs.prototype.init = function () {
    if (this._initPromise) return this._initPromise;
    var self = this;
    this._initPromise = Promise.all([this._loadStrings(), this._loadIcons(), this._loadExternalFonts()]).then(function () {
      if (self._destroyed) return self;   // a failed create() rolled this editor back mid-init
      self._build();              // builds everything; moves the container's content in
      self._initSaveChannel();
      self._registerCoreCommands();
      if (typeof self._registerExtraCommands === 'function') self._registerExtraCommands();
      if (typeof self._registerTableCommands === 'function') self._registerTableCommands();
      if (typeof self._loadPersistedUI === 'function') self._loadPersistedUI();
      if (typeof self._startAutosave === 'function') self._startAutosave();
      if (typeof self._startDrafts === 'function') self._startDrafts();
      self._bindEvents();
      // Fetch the icons this bar will draw, then render once with them in place. Later renders
      // (a contextual tab, a plugin command) fetch only their own missing icons and patch those
      // controls in place, so the bar is never rebuilt just because an icon arrived.
      return self._preloadToolbarIcons().then(function () {
        if (self._destroyed) return self;
        self._renderToolbar();
        // Plugins and the built-in tools add commands and flip features while _ready is still false, so
        // none of that re-renders. Rendering the bar again after them is only needed when a command
        // actually appeared: an editor with no plugins used to build the whole bar twice for nothing.
        var commandsBeforePlugins = self.commands.size;
        self._initPlugins();
        // Counted here, not after the built-ins: those always add commands (search), and a count taken
        // later would ask for the second render on every editor.
        var commandsAfterPlugins = self.commands.size;
        // Built-in tools run after plugins: a plugin may add the content they act on (snippets,
        // templates), and their commands still exist before _ready is set.
        if (typeof self._initSearch === 'function') self._initSearch();
        if (typeof self._initWordCount === 'function') self._initWordCount();
        if (typeof self._initImageResize === 'function') self._initImageResize();
        if (typeof self._initImageSlots === 'function') self._initImageSlots();
        if (typeof self._initAltPrompt === 'function') self._initAltPrompt();
        // The core and the extra commands register themselves directly, and plugins have just added
        // theirs, so this is the one place that sees all of them before the bar is built.
        self._applyPlainProfile();
        if (self.options.lazyPlugins && self.options.lazyPlugins.length) {
          self.loadPlugins(self.options.lazyPlugins).catch(function (err) {
            console.warn('AuroraDocs: lazy plugin load failed: ' + (err && err.message));
          });
        }
        // An explicit toolbar layout owns the bar, so grouped menus would hide its commands.
        // Grouping registers the menu commands and hides their members, so the bar has to be drawn
        // again to show them. Without this an editor whose plugins add no commands grouped after its
        // last render and showed no menus at all.
        if (self.options.toolbarMenus && !self._ribbonOn() && !self._toolbarGroups()
          && self._groupToolbar()) self._renderToolbar();
        // Plugins add commands during init, before _ready is set, so addCommand did not re-render
        // the toolbar. Render it once more so their buttons appear.
        if (commandsAfterPlugins !== commandsBeforePlugins) self._renderToolbar();
        // The last render can have marked icons from plugin commands. Wait for them briefly, then
        // hand the editor over: a slow icon must not delay the first edit.
        return self._withIconDeadline(
          self._hydrateIcons([self.toolbar, self._contextBar, self._selectionBar])
        ).then(function () {
          if (self._destroyed) return self;
          self._ready = true;
          if (self.options.locked) self.setLocked(true);   // a locked editor starts locked, before onReady
          self.emit('ready', self);
          if (typeof self.options.onReady === 'function') self.options.onReady.call(self, self);
          // A slow or timed-out load still fills the bar in when it lands, and the icons a bar does
          // not draw yet are warmed when the page is idle.
          self._hydrateIcons([self.toolbar, self._contextBar, self._selectionBar]).catch(function () {});
          if (typeof self._prefetchIconsIdle === 'function') self._prefetchIconsIdle();
          return self;
        });
      });
    });
    // ready() may be called before init(): a rejected init has to settle that promise too, or it
    // waits for a build that will never happen.
    if (this._readyResolve) this._initPromise.then(this._readyResolve, this._readyResolve);
    return this._initPromise;
  };

  /**
   * Resolves once the editor is built, or at once when it already is.
   *
   * createAll() settles when its eager editors are built, so with `initOnVisible` the editors after
   * the first are still unbuilt at that moment. This is how a page waits for one of those before
   * reading its `root` or setting content. An editor destroyed before it was ever built resolves
   * too: there is nothing left to wait for.
   */
  AuroraDocs.prototype.ready = function () {
    var self = this;
    if (this._readyPromise) return this._readyPromise;
    if (this._ready || this._destroyed) return Promise.resolve(this);
    this._readyPromise = new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        self.off('ready', finish);
        self.off('destroy', finish);
        resolve(self);
      }
      self._readyResolve = finish;
      self.on('ready', finish);
      self.on('destroy', finish);
      // A rejected init() is a third settled state: the editor will never build, so a waiter must
      // not hang. The mount() rollback destroys it as well, which finishes the same way.
      if (self._initPromise) self._initPromise.then(finish, finish);
    });
    return this._readyPromise;
  };

  /** Removes the editor. Returns the document HTML; destroy({ restore: true }) puts it back in the container. */
  AuroraDocs.prototype.destroy = function (options) {
    if (this._destroyed) return null;
    forgetLazy(this);
    if (!this.root) {              // created but never built: nothing to remove
      this._destroyed = true;
      // Listeners still hear it: a ready() waiting on an editor that will never be built would
      // otherwise wait forever, and this is the only signal such an editor produces.
      this.emit('destroy', this);
      unregisterEditor(this);
      return null;
    }
    var html = this.getHTML();
    this._destroyed = true;
    this.emit('destroy', this);
    var self = this;
    Object.keys(this.plugins).forEach(function (name) {
      var p = self.plugins[name];
      if (p && typeof p.destroy === 'function') p.destroy.call(self);
    });
    // The registry and the per-instance APIs outlive the DOM: clear them so a destroyed editor
    // keeps no plugin state, and a later instance cannot see a stale command.
    this.plugins = {};
    this._pluginApi = Object.create(null);
    this._pluginCommands = Object.create(null);
    this.closeModals();
    this._closePopover();
    this._closeContextMenu();
    document.removeEventListener('selectionchange', this._onSelectionChange);
    if (this._pageThemeObserver) { this._pageThemeObserver.disconnect(); this._pageThemeObserver = null; }
    if (this._pageThemeMedia) {
      var media = this._pageThemeMedia;
      this._pageThemeMedia = null;
      if (media.mq.removeEventListener) media.mq.removeEventListener('change', media.fn);
      else if (media.mq.removeListener) media.mq.removeListener(media.fn);
    }
    // The resize listener is on window and the notice/history timers outlive the root element,
    // so both have to be released here or a destroyed editor keeps running in the page.
    if (this._resizeHandler) { window.removeEventListener('resize', this._resizeHandler); this._resizeHandler = null; }
    // Fullscreen (extras) locks the page and listens for a print: a destroyed editor must leave
    // neither behind.
    if (this._fsResize) {
      window.removeEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._fsResize);
      this._fsResize = null;
    }
    if (this._fsKey) { document.removeEventListener('keydown', this._fsKey, true); this._fsKey = null; }
    if (this._onBeforePrint) {
      window.removeEventListener('beforeprint', this._onBeforePrint);
      window.removeEventListener('afterprint', this._onAfterPrint);
      this._onBeforePrint = null;
      this._onAfterPrint = null;
    }
    if (typeof this._lockPageScroll === 'function') this._lockPageScroll(false);
    if (this._iconRecovery) { this._iconRecovery(); this._iconRecovery = null; }
    // The prefetch waits for the first click or key press; a destroyed editor must not keep those
    // listeners on a root that outlives it.
    if (this._prefetchCleanup) { this._prefetchCleanup(); this._prefetchCleanup = null; }
    if (this._ribbonResizeObs) { this._ribbonResizeObs.disconnect(); this._ribbonResizeObs = null; }
    if (this._ribbonLayoutFrame) { cancelAnimationFrame(this._ribbonLayoutFrame); this._ribbonLayoutFrame = null; }
    clearTimeout(this._notifyTimer);
    clearTimeout(this._dirtyTimer);
    this._closeSaveConflict();
    this._saveControllers.forEach(function (controller) {
      try { controller.abort(); } catch (e) { /* already aborted */ }
    });
    this._saveControllers = [];
    if (this._saveChannel) {
      try { this._saveChannel.close(); } catch (e) { /* already closed */ }
      this._saveChannel = null;
    }
    if (this._sourceAdapter && this._sourceAdapter.destroy) this._sourceAdapter.destroy();
    if (this._form) {
      if (this._formClick) this._form.removeEventListener('click', this._formClick, true);
      if (this._formSubmit) this._form.removeEventListener('submit', this._formSubmit, true);
      if (this._formReset) this._form.removeEventListener('reset', this._formReset);
      this._form = null;
    }
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    if (!this._mountTextarea && this._dataTextarea) {
      // A textarea from inside the mount target goes back to its form with the current document.
      // A restore keeps it hidden under the rendered document; a plain destroy shows it again.
      this._dataTextarea.value = html;
      if (!(options && options.restore)) {
        this._dataTextarea.hidden = !!this._taHidden;
        if (this._taDisplay) this._dataTextarea.style.display = this._taDisplay;
        else this._dataTextarea.style.removeProperty('display');
      }
    }
    if (this._mountTextarea) {
      // The textarea is the page's data field: give it back, visible and holding the current
      // document, in the place the editor occupied.
      var ta = this._mountTextarea;
      ta.value = html;
      ta.hidden = false;
      if (this._taDisplay) ta.style.display = this._taDisplay; else ta.style.removeProperty('display');
      if (this.container && this.container.parentNode) this.container.parentNode.replaceChild(ta, this.container);
      this.container = ta;
    } else if (options && options.restore && this.container) {
      // Put the document back where the editor was, but keep the form controls that lived there:
      // they are the page's fields, not part of the document being edited.
      var kept = (this._keptFields || []).filter(function (el) { return el.parentNode === self.container; });
      kept.forEach(function (el) { self.container.removeChild(el); });
      AuroraDocs.setHTML(this.container, html);
      kept.forEach(function (el) { self.container.appendChild(el); });
      this.container.classList.remove('aurora-host');
      // Leave the profile with the restored document, so mounting it again reads the same language
      // instead of reopening an email or plain document as rich HTML.
      this.container.setAttribute('data-markup', this.markup);
    }
    this._listeners = Object.create(null);
    this.commands.clear();
    unregisterEditor(this);
    return html;
  };

  // One fetch and parse per language file for the whole page, keyed by langPath + lang. Every editor
  // that asks for the same file shares the request; the per-instance options.strings and the plugin
  // strings are applied afterwards, so an editor still gets its own copy of the strings.
  var langFiles = Object.create(null);
  var warnedLang = Object.create(null);

  /** Forget loaded language files (and the once-per-URL warnings), so the next editor fetches again. */
  AuroraDocs.clearLanguageCache = function () {
    langFiles = Object.create(null);
    warnedLang = Object.create(null);
  };

  /** Gives a dialog, menu or popup mounted under <body> the editor's direction. */
  AuroraDocs.prototype._panelDirection = function (el) {
    if (!el || !el.setAttribute) return el;
    if (this._explicitDirection || this._direction === 'rtl' || this._direction === 'auto') {
      el.setAttribute('dir', this._direction);
    }
    return el;
  };

  AuroraDocs.prototype._loadStrings = function () {
    var self = this;
    var lang = this.options.lang;
    var url = this.options.langPath + lang + '.json';
    // Keys the page chose explicitly: the language file and options.strings. Plugins register
    // their own English/German defaults later, and these have to win over them, so a
    // translation can live in the language file alone.
    var overrides = {};
    if (!langFiles[url]) {
      langFiles[url] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).catch(function (err) {
        // A failure is not memoised: the next editor retries, so a page that comes back online
        // still gets its translation instead of English for the rest of the session.
        delete langFiles[url];
        throw err;
      });
    }
    return langFiles[url].then(function (data) {
      self._strings = Object.assign({}, DEFAULT_STRINGS, data);
      overrides = Object.assign({}, data);
    }).catch(function (err) {
      if (!warnedLang[url]) {
        warnedLang[url] = true;      // one warning per file, however many editors are on the page
        console.warn('AuroraDocs: could not load ' + url + ' (' + err.message + '), using English.');
      }
      self._strings = Object.assign({}, DEFAULT_STRINGS);
    }).then(function () {
      if (isPlainObject(self.options.strings)) {
        Object.assign(self._strings, self.options.strings);
        Object.assign(overrides, self.options.strings);
      }
      self._langOverrides = overrides;
    });
  };

  /* ---------- external fonts (Google Fonts or self-hosted) ---------- */

  // Stylesheets already added to the page, by URL, so a font is never loaded twice.
  var fontSheets = {};

  /** Loads one font stylesheet once. Resolves true when it loaded, false when it failed. */
  function loadFontSheet(href) {
    if (fontSheets[href]) return fontSheets[href];
    fontSheets[href] = new Promise(function (resolve) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = function () { resolve(true); };
      link.onerror = function () { resolve(false); };
      document.head.appendChild(link);
    });
    return fontSheets[href];
  }

  /** Adds a font to the menu from its name, family and stylesheet. Public so plugins can add fonts too. */
  AuroraDocs.prototype.addFont = function (font) {
    // Returns a Promise in every case, so a bad entry is a rejection the caller can handle.
    if (!font || !font.name || !font.family) return Promise.reject(new Error('addFont needs name and family'));
    var list = this.options.fonts = (this.options.fonts || []).slice();
    var existing = list.findIndex(function (f) { return f.name === font.name; });
    var entry = { name: font.name, family: font.family, href: font.href || null };
    if (existing >= 0) list[existing] = entry; else list.push(entry);
    if (entry.href) return loadFontSheet(entry.href).then(function () { return entry; });
    return Promise.resolve(entry);
  };

  /** Loads the fonts listed in the externalFonts option, then adds them to the font menu. */
  AuroraDocs.prototype._loadExternalFonts = function () {
    var self = this;
    var list = this.options.externalFonts || [];
    return Promise.all(list.map(function (font) {
      return self.addFont(font).catch(function () {
        // A bad entry is skipped; the editor still starts.
        return null;
      });
    }));
  };

  /** The URL one icon file is fetched from. */
  AuroraDocs.prototype._iconUrl = function (name) {
    var folder = this.options.iconPath || 'icons/';
    // The shipped default follows the editor's own folder. An explicit path is the host's, and
    // stays page-relative so moving the editor does not move the host's artwork.
    if (folder === DEFAULT_OPTIONS.iconPath) folder = scriptRoot() + folder;
    return folder + name + '.svg';
  };

  /** Where the sprite lives, or null when one-file-per-icon was asked for. */
  AuroraDocs.prototype._spriteUrl = function () {
    var sprite = this.options.iconSprite;
    if (sprite === false) return null;
    if (typeof sprite === 'string' && sprite) return sprite;
    return this._iconUrl('sprite');
  };

  /**
   * Fetches one icon into _icons and resolves true when it is available. The transports in order are
   * options.icons, the inline map, the sprite, then the icon's own file; a failure is not cached, so
   * the next demand after the cooldown tries again. `force` skips that cooldown for an explicit retry.
   */
  AuroraDocs.prototype._loadIcon = function (name, force) {
    var self = this;
    var override = this.options.icons && this.options.icons[name];
    if (override && /^\s*<svg/i.test(override)) { this._icons[name] = override; return Promise.resolve(true); }
    // A host-supplied URL beats every built-in transport.
    if (override) return this._fetchIconFile(name, override, force);
    var inline = AuroraDocs.inlineIcons;
    if (inline && inline[name]) { this._icons[name] = inline[name]; return Promise.resolve(true); }
    var sprite = this._spriteUrl();
    if (!sprite) return this._fetchIconFile(name, this._iconUrl(name), force);
    return loadSprite(sprite).then(function (symbols) {
      if (symbols && symbols[name]) { self._icons[name] = symbols[name]; return true; }
      // An older sprite, a gap in it, or a failed fetch: the file is still the truth.
      return self._fetchIconFile(name, self._iconUrl(name), force);
    });
  };

  /**
   * One file per icon. Concurrent calls for the same file share one request, and a failure is
   * remembered only until the cooldown ends, so a later render can try the file again.
   */
  AuroraDocs.prototype._fetchIconFile = function (name, src, force) {
    var self = this;
    if (iconCache[src] !== undefined) { this._icons[name] = iconCache[src]; return Promise.resolve(true); }
    if (iconFetches[src]) {
      return iconFetches[src].then(function (ok) {
        if (ok) self._icons[name] = iconCache[src];
        return ok;
      });
    }
    if (!force && iconMisses[src] && Date.now() - iconMisses[src] < ICON_RETRY_MS) {
      this._icons[name] = null;
      return Promise.resolve(false);
    }
    var job = fetch(src).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      iconCache[src] = text;
      delete iconMisses[src];
      self._icons[name] = text;
      return true;
    }).catch(function () {
      iconMisses[src] = Date.now();
      self._icons[name] = null;
      return false;
    }).then(function (ok) {
      delete iconFetches[src];
      return ok;
    });
    iconFetches[src] = job;
    return job;
  };

  /**
   * Loads a set of icons, skipping the ones already in _icons. Resolves true when at least one
   * was fetched successfully, so the caller knows whether anything is worth drawing again.
   */
  AuroraDocs.prototype._ensureIcons = function (names, force) {
    var self = this;
    var wanted = [];
    (names || []).forEach(function (name) {
      if (name && !self._icons[name] && wanted.indexOf(name) < 0) wanted.push(name);
    });
    if (!wanted.length) return Promise.resolve(false);
    return Promise.all(wanted.map(function (name) { return self._loadIcon(name, force); }))
      .then(function (results) { return results.indexOf(true) >= 0; });
  };

  /**
   * Icons are fetched when something first draws them, not at start-up: the toolbar, the caret
   * bars and Quick Access mark the icons they need, and _hydrateIcons fills them in. This hook
   * stays in the init chain so an overridden loader can still fail the build, as before.
   */
  AuroraDocs.prototype._loadIcons = function () {
    return Promise.resolve();
  };

  /**
   * Loads the icons the current bar layout will draw, before its first render, so the bar is not
   * painted as text and then replaced. Later renders only fetch their own new icons.
   */
  AuroraDocs.prototype._preloadToolbarIcons = function () {
    if (typeof this._toolbarIconNames !== 'function') return Promise.resolve(false);
    return this._withIconDeadline(this._ensureIcons(this._toolbarIconNames()));
  };

  /**
   * Resolves with the promise's value, or false once `ms` passes. Artwork is not a precondition for
   * editing: a stalled icon request must not hold ready() (or onReady) hostage.
   */
  AuroraDocs.prototype._withIconDeadline = function (promise, ms) {
    var limit = typeof ms === 'number' ? ms : this.options.iconPreloadMs;
    if (!limit || limit <= 0) return promise;
    return new Promise(function (resolve) {
      var settled = false;
      var finish = function (value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      var timer = setTimeout(function () { if (!settled) { settled = true; resolve(false); } }, limit);
      promise.then(finish, function () { finish(false); });
    });
  };

  /**
   * Loads the contextual table icons the first time a table command is drawn or the table command
   * is hovered. Resolves true when this call fetched them; false when they were already loaded,
   * were supplied through options.icons, or the build has no tables.
   */
  AuroraDocs.prototype._ensureTableIcons = function (force) {
    if (!AuroraDocs.hasTables || this._tableIconsLoaded) return Promise.resolve(false);
    if (this._tableIconsPromise) return this._tableIconsPromise;
    var self = this;
    var names = ICON_NAMES.filter(function (name) {
      return name.indexOf(TABLE_ICON_PREFIX) === 0 && !self._icons[name];
    });
    if (!names.length) { this._tableIconsLoaded = true; return Promise.resolve(false); }
    this._tableIconsPromise = this._ensureIcons(names, force).then(function (loaded) {
      // A failed set stays unloaded, so the next use after the cooldown retries it.
      self._tableIconsLoaded = !!loaded;
      self._tableIconsPromise = null;
      return !!loaded;
    });
    return this._tableIconsPromise;
  };

  /** Builds the whole editor, moves the container's content into the editing area, then clears the container. */
  AuroraDocs.prototype._build = function () {
    if (this._modalBuildersInit) this._modalBuildersInit();
    var o = this.options;
    // A textarea is the page's data field when it is the target, when it sits inside the mount
    // target (a CMS template often wraps it), or when it is beside the editor in the same form.
    // It seeds the editor from its value and stays hidden; its markup is never content.
    var wantedField = (o.save || {}).field || 'content';
    // Prefer the field the form names; a form with one unclaimed textarea is using it for the
    // document even when its name differs from save.field (the save path then mirrors into it).
    var pickArea = function (list) {
      var only = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].closest('.aurora-host')) continue;
        if (list[i].name === wantedField) return list[i];
        if (only === null) only = list[i]; else only = false;
      }
      return only || null;
    };
    // Mounting on the <form> itself must not turn its labels, buttons and hidden fields into
    // document content: put the editor where the form's data textarea is and leave the form whole.
    if (this.container.nodeName === 'FORM') {
      var formField = pickArea(this.container.querySelectorAll('textarea'));
      if (formField) {
        var formHost = document.createElement('div');
        this._taHidden = formField.hidden;
        this._taDisplay = formField.style.display;
        formField.hidden = true;
        formField.style.display = 'none';
        formField.parentNode.insertBefore(formHost, formField);
        formHost.appendChild(formField);
        this._mountTextarea = formField;
        this.container = formHost;
      }
    }
    var dataArea = this._mountTextarea;
    var formArea = false;
    if (!dataArea && this.container.querySelectorAll) {
      dataArea = pickArea(this.container.querySelectorAll('textarea'));
    }
    if (!dataArea && this.container.closest) {
      var ownForm = this.container.closest('form');
      dataArea = pickArea(ownForm ? ownForm.querySelectorAll('textarea') : []);
      formArea = !!dataArea;
    }
    this._dataTextarea = dataArea;
    if (dataArea && !this._mountTextarea) {
      this._taHidden = dataArea.hidden;
      this._taDisplay = dataArea.style.display;
      dataArea.hidden = true;
      dataArea.style.display = 'none';
    }
    // An empty field beside the editor does not erase content already in the mount target;
    // on reload it is the non-empty saved value that seeds the editor.
    var original = o.initialContent !== null ? String(o.initialContent)
      : this._mountTextarea ? this._mountTextarea.value
      : formArea && !String(dataArea.value).trim() ? this.container.innerHTML
      : dataArea ? dataArea.value
      : this.container.innerHTML;
    var placement = ['top', 'bottom', 'left', 'right'].indexOf(o.placement) >= 0 ? o.placement : 'top';
    var explicitDirection = optionDirection(o.direction);
    this._direction = explicitDirection || languageDirection(o.lang);
    this._explicitDirection = !!explicitDirection;
    var self = this;

    this.root = make('div', {
      class: 'aurora aurora-tb-' + placement + ' aurora-theme-' + (o.theme === 'auto' ? AuroraDocs.pageTheme() : normalizeTheme(o.theme)),
      id: this.ns,
      'data-aurora-instance': this.uid,
      'data-markup': this.markup
    });
    // A right-to-left interface language (or an explicit direction) sets dir on the root, so the
    // toolbar and content inherit it. Dialogs and body-level panels copy it through _panelDirection.
    if (this._explicitDirection || this._direction === 'rtl' || this._direction === 'auto') {
      this.root.setAttribute('dir', this._direction);
    }
    // A page with several editors needs to tell them apart: name this editor's group from the
    // option, or from the container's own aria-label / aria-labelledby.
    var labelHost = this._hostEl || this.container;
    var hostLabel = (labelHost.getAttribute && labelHost.getAttribute('aria-label')) || '';
    var hostLabelId = (labelHost.getAttribute && labelHost.getAttribute('aria-labelledby')) || '';
    var editorLabel = o.label || hostLabel;
    if (editorLabel) {
      this.root.setAttribute('role', 'group');
      this.root.setAttribute('aria-label', editorLabel);
    } else if (hostLabelId) {
      this.root.setAttribute('role', 'group');
      this.root.setAttribute('aria-labelledby', hostLabelId);
    }
    if (o.theme === 'auto') this._watchPageTheme();
    var styleVars = { '--aurora-min-height': o.minHeight, '--aurora-max-height': o.maxHeight };
    if (o.maxHeight === null) delete styleVars['--aurora-max-height'];
    Object.keys(styleVars).forEach(function (k) { if (styleVars[k]) self.root.style.setProperty(k, styleVars[k]); });
    if (isPlainObject(o.styles)) {
      this._toastVars = toastStyleVars(o.styles);
      Object.keys(o.styles).forEach(function (k) { self.root.style.setProperty(k, o.styles[k]); });
    }

    this.main = make('div', { class: 'aurora-main' });
    this.toolbar = make('div', { class: 'aurora-toolbar', role: 'toolbar', 'aria-label': this.t('toolbar') });
    if (o.autoHideToolbar) this._setupAutoHide();
    // A collapsed side toolbar sits in a narrow rail; the full toolbar opens from it as a panel over the page.
    var sideCollapsed = (placement === 'left' || placement === 'right') && o.sideToolbar === 'collapsed';
    this._sideCollapsed = sideCollapsed;
    if (sideCollapsed) this._setupCollapsedSide();
    this.body = make('div', { class: 'aurora-body' });
    this.editable = make('div', {
      class: 'aurora-editable', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true',
      'aria-label': this.t('editorArea'), 'data-placeholder': o.placeholder, spellcheck: 'true'
    });
    // A plain-text profile asks the browser for a text-only surface and hides the formatting
    // commands, so text stays text even where plaintext-only is not supported.
    this._applyEditingSurface();
    this.sourceArea = make('textarea', {
      class: 'aurora-codeview', hidden: true, spellcheck: 'false', 'aria-label': this.t('code'), wrap: 'off'
    });
    this.cmHost = make('div', { class: 'aurora-cm-host', hidden: true });
    this.colorInput = make('input', { type: 'color', style: { position: 'absolute', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' }, tabindex: '-1', 'aria-hidden': 'true' });
    this.statusLeft = make('output', { class: 'aurora-left', 'aria-live': 'polite' });
    this.profileBtn = make('button', { type: 'button', class: 'aurora-profile-badge', 'aria-haspopup': 'dialog' });
    this.statusDirty = make('span', { class: 'aurora-dirty' });
    this.statusExtra = make('span', { class: 'aurora-extra' });
    this.statusRight = make('output', { class: 'aurora-right' }, [this.profileBtn, this.statusDirty, this.statusExtra]);
    this.profileBtn.addEventListener('click', function () { this.openModal('profile'); }.bind(this));
    // A full-width slot above the notice cells. Plugins such as search use it so their bar can span
    // the whole status row without taking the room that notices need.
    this.statusWide = make('div', { class: 'aurora-wide', hidden: 'hidden' });
    this.status = make('footer', { class: 'aurora-status' }, [this.statusWide, this.statusLeft, this.statusRight]);

    this.body.appendChild(this.editable);
    this.body.appendChild(this.sourceArea);
    this.body.appendChild(this.cmHost);
    // Toolbar first for top/left, last for bottom/right.
    var toolbarFirst = placement === 'top' || placement === 'left';
    this.main.appendChild(toolbarFirst ? this.toolbar : this.body);
    this.main.appendChild(toolbarFirst ? this.body : this.toolbar);
    // A collapsed side toolbar keeps its rail on the toolbar's own side, in the layout.
    if (this._sideCollapsed && this.railButton) {
      this.main.insertBefore(this.railButton, toolbarFirst ? this.toolbar : this.body);
    }
    this.root.appendChild(this.main);
    this.root.appendChild(this.colorInput);
    this.root.appendChild(this.status);

    // Controls that sit in the container belong to the page's form, not to the document being
    // edited. The sanitiser drops them and the next step removes the rest of the container, which
    // would delete the hidden fields a form posts. Keep them, in place, in any save mode.
    var keptFields = [];
    // A hidden field is form state wherever it sits, including inside a wrapper element.
    Array.prototype.forEach.call(this.container.querySelectorAll('input[type="hidden"]'), function (el) {
      keptFields.push(el);
    });
    Array.prototype.forEach.call(this.container.children, function (el) {
      if (/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(el.nodeName) && keptFields.indexOf(el) < 0) keptFields.push(el);
    });
    this._keptFields = keptFields;
    // The same controls are also present in the container's HTML. Remove them from the content
    // copy before it becomes editable, so a posts-once field is not duplicated inside the editor
    // (and does not become a second form control with the same name).
    var contentHolder = make('template');
    AuroraDocs.setHTML(contentHolder, original);
    Array.prototype.forEach.call(contentHolder.content.querySelectorAll('input[type="hidden"]'), function (el) {
      el.parentNode.removeChild(el);
    });
    Array.prototype.forEach.call(contentHolder.content.children, function (el) {
      if (/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(el.nodeName)) el.parentNode.removeChild(el);
    });
    original = contentHolder.innerHTML;
    // Editing area gets the original content, sanitised. Then the original is removed.
    this._setEditableHTML(original);
    this._savedHTML = this.getHTML();
    while (this.container.firstChild) this.container.removeChild(this.container.firstChild);
    this.container.appendChild(this.root);
    keptFields.forEach(function (el) { this.container.appendChild(el); }, this);
    this.container.classList.add('aurora-host');
    this._updateState();
    this._initialHTML = this.getHTML();
    this._bindForm();
  };

  /** Caches the enclosing form and keeps the document field ready for every submit path. */
  AuroraDocs.prototype._saveForm = function () {
    if (this._form && this._form.isConnected) return this._form;
    this._form = (this.root && this.root.closest && this.root.closest('form'))
      || (this.editable && this.editable.closest('form')) || null;
    return this._form;
  };

  AuroraDocs.prototype._bindForm = function () {
    var form = this._saveForm();
    if (!form) return;
    var self = this;
    // Remember which button submitted (a CMS may have "Save draft" and "Publish" side by side).
    this._formClick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button, input') : null;
      // The toolbar's own Save button is type=button and is not a submitter; requestSubmit()
      // throws for anything that is not a submit button in this form.
      var isSubmit = t && ((t.tagName === 'BUTTON' && t.type === 'submit')
        || (t.tagName === 'INPUT' && /^(submit|image)$/.test(t.type)));
      if (isSubmit && form.contains(t)) self._lastSubmitter = t;
    };
    // Any submit path (the toolbar, a button that was in the container, Enter, a script calling
    // form.requestSubmit()) writes the current document first, so a native post is never stale.
    this._formSubmit = function (e) {
      // Button mode always syncs. In any mode a textarea data field is the editor's storage, so a
      // native submit must carry the current document too.
      if (self._destroyed) return;
      if (self._saveVia() !== 'button' && !self._dataTextarea) return;
      try {
        self._syncSaveField(self.getHTML());
      } catch (err) {
        e.preventDefault();
      }
    };
    this._formReset = function () {
      if (!self._destroyed) self._resetFromForm();
    };
    form.addEventListener('click', this._formClick, true);
    // Capture: the page's own submit handler must see the current document in the field.
    form.addEventListener('submit', this._formSubmit, true);
    form.addEventListener('reset', this._formReset);
  };

  /** Writes the document into the form's named field, adding a hidden one only when it is needed. */
  AuroraDocs.prototype._syncSaveField = function (html) {
    var form = this._saveForm();
    if (!form) return null;
    var field = (this.options.save || {}).field || 'content';
    var found = form.elements ? form.elements.namedItem(field) : null;
    // A radio group answers with a RadioNodeList, not an element: only a text-carrying member can
    // hold the document, and adding a second field with the same name would post both values.
    if (found && !found.tagName && typeof found.length === 'number') {
      var list = Array.prototype.filter.call(found, function (el) {
        return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(hidden|text|search)$/.test(el.type));
      });
      if (!list.length) {
        var clash = new Error(this.t('saveFieldClash'));
        this.notify(this.t('saveFailed') + ': ' + clash.message, 'error');
        throw clash;
      }
      found = list[0];
    }
    // One radio or checkbox with the field's name is not a group yet, but it still cannot hold
    // the document, and a hidden field beside it would post two values.
    if (found && found.tagName === 'INPUT' && /^(radio|checkbox)$/.test(found.type)) {
      var single = new Error(this.t('saveFieldClash'));
      this.notify(this.t('saveFailed') + ': ' + single.message, 'error');
      throw single;
    }
    var usable = found && (found.tagName === 'TEXTAREA'
      || (found.tagName === 'INPUT' && /^(hidden|text|search)$/.test(found.type)));
    if (!usable) {
      found = make('input', { type: 'hidden', name: field });
      form.appendChild(found);
    }
    found.value = html;
    // A textarea under another name is still the page's visible copy of the document: keep it in
    // step without dropping the field the server already reads.
    if (this._dataTextarea && this._dataTextarea !== found && this._dataTextarea.isConnected) {
      this._dataTextarea.value = html;
    }
    this._saveField = found;
    // A hidden field beside the content, so a native form post names the profile too.
    if ((this.options.save || {}).markupField) {
      var mf = this._saveMarkupField && this._saveMarkupField.isConnected
        ? this._saveMarkupField : make('input', { type: 'hidden', name: this.options.save.markupField });
      mf.value = this.markup;
      if (!mf.isConnected) form.appendChild(mf);
      this._saveMarkupField = mf;
    }
    // A native post carries the whole form, so the CMS data needs a field of its own. It follows
    // the same rule as the document field: reuse a field the page already reads, and refuse a
    // name that cannot hold the value instead of posting it twice.
    var saveCfg = this.options.save || {};
    if (saveCfg.data !== undefined) {
      var payload = typeof saveCfg.data === 'function' ? saveCfg.data.call(this, html, this) : saveCfg.data;
      var dataName = saveCfg.dataField || 'data';
      var holder = form.elements ? form.elements.namedItem(dataName) : null;
      var holdsText = holder && (holder.tagName === 'TEXTAREA'
        || (holder.tagName === 'INPUT' && /^(hidden|text|search)$/.test(holder.type)));
      if (holder && !holdsText) {
        var dataClash = new Error(this.t('saveFieldClash'));
        this.notify(this.t('saveFailed') + ': ' + dataClash.message, 'error');
        throw dataClash;
      }
      if (!holder) {
        holder = make('input', { type: 'hidden', name: dataName });
        form.appendChild(holder);
      }
      holder.value = payload === undefined || payload === null ? '' : JSON.stringify(payload);
      this._saveDataField = holder;
    }
    return found;
  };

  /** form.reset(): discard edits, put the content the editor started with back, and start clean. */
  AuroraDocs.prototype._resetFromForm = function () {
    this._setEditableHTML(this._initialHTML || '');
    // A textarea mount starts from the textarea's value; keep the field in step with what the
    // browser has just put back, including when initialContent overrode it.
    if (this._dataTextarea) this._syncSaveField(this._initialHTML || '');
    this._imgCount = this.editable.querySelectorAll('img').length;
    this._history = [this._snapshot()];
    this._historyIndex = 0;
    this._savedHTML = this.getHTML();
    this._lastSubmitter = null;
    this._setDirty(false);
    if (typeof this._clearDraft === 'function') this._clearDraft();
    this.afterEdit();
  };

  // The four camelCase plugin names from before 1.0. A page that still uses one keeps working, but
  // the manifest's aliases are the source the loader reads; this copy covers a direct `plugins`
  // option, which never fetches the manifest.
  var LEGACY_PLUGIN_NAMES = {
    themeSelect: 'theme-select',
    codeLang: 'code-lang',
    cellStyle: 'cell-style',
    googleFonts: 'google-fonts'
  };

  AuroraDocs.prototype._initPlugins = function () {
    var self = this;
    this._pluginEntries = Object.create(null);
    this.options.plugins.forEach(function (entry) {
      var wanted = typeof entry === 'string' ? entry : entry && entry.name;
      var resolved = typeof wanted === 'string' ? (LEGACY_PLUGIN_NAMES[wanted] || wanted) : wanted;
      if (resolved !== wanted) {
        console.warn('AuroraDocs: plugin "' + wanted + '" was renamed to "' + resolved + '"');
      }
      var plugin = typeof entry === 'string' ? pluginRegistry[resolved] : entry;
      if (!plugin) { console.warn('AuroraDocs: unknown plugin "' + wanted + '"'); return; }
      // Keep the definition, not just the instance: a later profile switch may need to initialize
      // this plugin again. Inline plugin objects are kept as they were passed.
      self._pluginEntries[plugin.name] = plugin;
    });
    this._syncPluginsForMarkup();
    this._syncSkippedPlugins();
  };

  /** The profiles a plugin declares, or null when it works in every profile. */
  function pluginProfiles(plugin) {
    var profiles = plugin.profiles || plugin.markup;
    return Array.isArray(profiles) ? profiles : null;
  }

  /** Initializes one plugin for this editor, exactly once. */
  AuroraDocs.prototype._activatePlugin = function (name) {
    var self = this;
    var plugin = this._pluginEntries && this._pluginEntries[name];
    if (!plugin || this.plugins[name]) return false;
    var profiles = pluginProfiles(plugin);
    if (profiles && profiles.indexOf(this.markup) < 0) return false;
    var pluginStrings = plugin.strings && (plugin.strings[this.options.lang] || plugin.strings.en);
    if (pluginStrings) Object.assign(this._strings, pluginStrings);
    if (this._langOverrides) Object.assign(this._strings, this._langOverrides);
    this.plugins[name] = plugin;
    delete this._pluginSkipped[name];
    var known = Object.create(null);
    this.commands.forEach(function (cmd, key) { known[key] = true; });
    var opts = (this.options.pluginOptions || {})[name] || {};
    var api = plugin.init.call(plugin, this, opts);
    this._pluginApi[name] = api && typeof api === 'object' ? api : {};
    this._pluginCommands[name] = [];
    this.commands.forEach(function (cmd, key) {
      if (!known[key]) self._pluginCommands[name].push(key);
    });
    this.emit('plugin-active', { name: name, api: this._pluginApi[name] });
    this._syncSkippedPlugins();
    return true;
  };

  /**
   * Removes a plugin's commands and API when the document profile no longer supports it. The
   * plugin's editor-scoped listeners are its own to release on the 'plugin-inactive' event; the
   * global destroy hook is not called because it may belong to another editor instance.
   */
  AuroraDocs.prototype._deactivatePlugin = function (name) {
    var plugin = this.plugins[name];
    if (!plugin) return false;
    var commands = this._pluginCommands[name] || [];
    commands.forEach(function (key) { this.commands.delete(key); }, this);
    var api = this._pluginApi[name];
    if (api && typeof api.destroy === 'function') {
      try { api.destroy.call(api, this); } catch (err) { console.error('AuroraDocs plugin cleanup failed:', err); }
    }
    delete this.plugins[name];
    delete this._pluginApi[name];
    delete this._pluginCommands[name];
    this.emit('plugin-inactive', { name: name });
    this._syncSkippedPlugins();
    return true;
  };

  /** Activates plugins the new profile supports and unloads those it does not. */
  AuroraDocs.prototype._syncPluginsForMarkup = function () {
    if (!this._pluginEntries) return;
    var self = this;
    Object.keys(this._pluginEntries).forEach(function (name) {
      var plugin = self._pluginEntries[name];
      var profiles = pluginProfiles(plugin);
      var supported = !profiles || profiles.indexOf(self.markup) >= 0;
      if (supported) {
        if (self.plugins[name]) return;
        self._activatePlugin(name);
      } else {
        if (self.plugins[name]) self._deactivatePlugin(name);
        if (!self._pluginSkipped[name]) self._pluginSkipped[name] = profiles.slice();
      }
    });
    this._syncSkippedPlugins();
  };

  /** Publishes the profile-skipped plugins on the root, so a host and its CSS can explain them. */
  AuroraDocs.prototype._syncSkippedPlugins = function () {
    if (!this.root) return;
    var names = Object.keys(this._pluginSkipped || {});
    if (names.length) this.root.setAttribute('data-plugin-skipped', names.join(' '));
    else this.root.removeAttribute('data-plugin-skipped');
    if (typeof this._syncProfileBadge === 'function') this._syncProfileBadge();
  };

  /** Active and profile-skipped plugins, with the profiles each skipped plugin supports. */
  AuroraDocs.prototype.pluginStatus = function () {
    var skipped = {};
    Object.keys(this._pluginSkipped || {}).forEach(function (name) {
      skipped[name] = (this._pluginSkipped[name] || []).slice();
    }, this);
    return { active: Object.keys(this.plugins), skipped: skipped, markup: this.markup };
  };
  AuroraDocs.prototype.getSkippedPlugins = function () { return this.pluginStatus().skipped; };


  /**
   * The document contract a host can show to a writer: profile, allowed link types, active and
   * skipped plugins, and the save-metadata schema the reference endpoints understand.
   */
  AuroraDocs.prototype.profileInfo = function () {
    var status = this.pluginStatus();
    return {
      markup: this.markup,
      linkTypes: linkTypesFor(this.markup, this.options.markupLinkTypes),
      activePlugins: status.active,
      skippedPlugins: status.skipped,
      metadataVersion: 1
    };
  };

  /** Keeps the small status-bar profile button in step with the document contract. */
  AuroraDocs.prototype._syncProfileBadge = function () {
    if (!this.profileBtn) return;
    var info = this.profileInfo();
    var skipped = Object.keys(info.skippedPlugins).length;
    var name = this.markup === 'plain' ? this.t('profilePlain') : this.markup === 'email' ? this.t('profileEmail') : this.t('profileHtml');
    this.profileBtn.textContent = name + (skipped ? ' · ' + skipped : '');
    this.profileBtn.title = this.t('profileBadgeTitle', { markup: name })
      + (skipped ? ' ' + this.t('pluginsSkipped') + ': ' + skipped : '');
    this.profileBtn.setAttribute('aria-label', this.profileBtn.title);
    this.profileBtn.setAttribute('data-markup', this.markup);
  };

  /* ---------- content ---------- */

  /** True when saved markup has visible text or content such as an image. */
  function markupHasContent(html) {
    if (!html) return false;
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html);
    var root = tpl.content;
    if (root.querySelector('img,picture,video,audio,iframe,hr,canvas,form,input,select,textarea,button')) return true;
    return root.textContent.replace(/[\s\u200B-\u200D\uFEFF]+/g, '').length > 0;
  }

  AuroraDocs.prototype._setEditableHTML = function (html, source) {
    var clean = this._markupOut(html || '', source || 'load');
    AuroraDocs.setHTML(this.editable, clean);
    this._normaliseRoot();
    if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
  };

  /** Returns sanitised HTML. Pass pretty=true to indent it for code view. */
  AuroraDocs.prototype.getHTML = function (pretty, source) {
    var html;
    if (this.mode === 'code') html = this._markupOut(this._sourceGet(), source);
    else {
      // Column-resize handles are editor chrome: strip them from a copy before saving.
      // The caret anchor that live inline conversion leaves after a converted element is editor chrome too.
      html = this._markupOut(this._contentHTML().replace(/\u200B/g, ''), source);
    }
    // Empty wrappers such as <p><br></p> are not content: save them as an empty string.
    // Images and other embedded content are kept even when they carry no text.
    if (!markupHasContent(html)) html = '';
    if (pretty) html = html.replace(/></g, '>\n<');
    return html;
  };

  AuroraDocs.prototype.setHTML = function (html, opts) {
    if (!(opts && opts.quiet)) this._warnContentLoss(html, 'setHTML');
    this._pushHistory();
    if (this.mode === 'code') this._sourceSet(this._markupOut(html, 'setHTML'));
    else this._setEditableHTML(html, 'setHTML');
    // Keep the picture count in step with replaced content, so the next edit still sweeps frames.
    this._imgCount = this.editable.querySelectorAll('img').length;
    this.afterEdit();
    this.emit('contentload', { html: html });
    return this;
  };

  /**
   * The serialisation pipeline: sanitise, then write the document in the editor's markup profile.
   * 'plain' reduces it to text in <p> elements, 'email' to markup a newsletter client can render.
   */
  AuroraDocs.prototype._markupOut = function (html, source) {
    var clean = this.sanitize(html, source);
    if (this.markup === 'plain') return plainMarkup(clean);
    if (this.markup === 'email') return emailMarkup(clean);
    return clean;
  };

  /**
   * Puts the editing surface in the profile's shape: text-only for 'plain', the normal rich area
   * for the rest. A locked or read-only editor keeps its non-editable surface.
   */
  AuroraDocs.prototype._applyEditingSurface = function () {
    if (!this.editable) return;
    var plain = this.markup === 'plain';
    this.editable.classList.toggle('aurora-plain-text', plain);
    if (this.editable.getAttribute('contenteditable') === 'false') return;
    this.editable.setAttribute('contenteditable', plain && supportsPlainTextOnly() ? 'plaintext-only' : 'true');
  };

  AuroraDocs.prototype.getText = function () {
    return this.mode === 'code' ? this.sanitize(this._sourceGet()).replace(/<[^>]+>/g, '') : this.editable.innerText;
  };

  AuroraDocs.prototype.getData = function (key) {
    return key === undefined ? Object.assign({}, this._data) : this._data[key];
  };
  AuroraDocs.prototype.setData = function (key, value) {
    this._data[key] = value;
    this.emit('data', { key: key, value: value });
    return this;
  };

  AuroraDocs.prototype.sanitize = function (html, source) {
    if (!this.options || !this.options.warnSanitizeLoss || typeof AuroraDocs.sanitizeReport !== 'function') {
      return AuroraDocs.sanitize(html, this.options && this.options.sanitize);
    }
    var result = AuroraDocs.sanitizeReport(html, this.options.sanitize);
    this._warnSanitizeLoss(result.report, source || 'sanitize');
    return result.html;
  };

  AuroraDocs.prototype.sanitizeReport = function (html) {
    if (typeof AuroraDocs.sanitizeReport !== 'function') {
      throw new Error('AuroraDocs.sanitizeReport: load js/aurora-sanitize.js first');
    }
    return AuroraDocs.sanitizeReport(html, this.options && this.options.sanitize);
  };

  AuroraDocs.prototype.isDirty = function () { return this._dirty; };

  AuroraDocs.prototype.focus = function () {
    if (this.mode === 'code') { this._sourceFocus(); return this; }
    this.editable.focus({ preventScroll: true });
    return this;
  };

  /** 'ajax' (the default) posts to save.url; 'button' lets an enclosing form submit itself. */
  AuroraDocs.prototype._saveVia = function () {
    var cfg = this.options.save || {};
    return cfg.submitBy === 'button' || cfg.submitby === 'button' ? 'button' : 'ajax';
  };

  /** Save: POSTs to options.save.url if set, else calls options.save.onSave. */
  AuroraDocs.prototype.save = function (options) {
    var self = this;
    var html = this.getHTML(false, 'save');
    var cfg = this.options.save || {};
    function complete(response) {
      if (self._setSaveState) self._setSaveState('saved');
      self._savedHTML = html;
      // A queued save may have been captured before the writer typed again. The server now holds
      // the older HTML, so keep the newer content dirty and keep its draft until that save lands.
      var stillCurrent = self.getHTML() === html;
      self._setDirty(!stillCurrent);
      if (stillCurrent && typeof self._clearDraft === 'function') self._clearDraft();
      self.emit('save', { html: html, response: response && response.data ? response.data : null });
      var current = self.options.save || {};
      if (typeof current.onSave === 'function') current.onSave.call(self, html, self);
      if (typeof self.options.onSave === 'function') self.options.onSave.call(self, html, self);
      self.notify(self.t('saved'), 'ok');
      self._announceSave(response);
      return html;
    }
    if (self._setSaveState) self._setSaveState('saving');
    if (this._saveVia() === 'button') {
      // A plain form post: write the sanitised HTML into the form's field and let the browser
      // submit it, so a server-rendered page needs no endpoint of its own.
      var form = this._saveForm();
      if (!form) {
        var missing = new Error(this.t('saveNoForm'));
        if (self._setSaveState) self._setSaveState('error');
        this.notify(this.t('saveFailed') + ': ' + missing.message, 'error');
        return Promise.reject(missing);
      }
      // Constraint validation runs before the submit event. report it, and stay dirty: calling
      // done() here used to claim "Saved" for a post the browser never sent.
      var invalid = form.checkValidity && !form.checkValidity() ? form.querySelector(':invalid') : null;
      if (invalid) {
        var bad = new Error(invalid.validationMessage || this.t('saveInvalid'));
        if (self._setSaveState) self._setSaveState('error');
        this.notify(this.t('saveFailed') + ': ' + bad.message, 'error');
        if (typeof invalid.focus === 'function') invalid.focus();
        return Promise.reject(bad);
      }
      try {
        this._syncSaveField(html);
      } catch (fieldError) {
        if (self._setSaveState) self._setSaveState('error');
        return Promise.reject(fieldError);
      }
      var submitter = (options && options.submitter) || this._lastSubmitter;
      var validSubmitter = submitter && submitter.form === form
        && ((submitter.tagName === 'BUTTON' && submitter.type === 'submit')
          || (submitter.tagName === 'INPUT' && /^(submit|image)$/.test(submitter.type)));
      if (!validSubmitter) submitter = null;
      // requestSubmit runs the form's own submit handlers and validation; submit() is the fallback.
      try {
        if (typeof form.requestSubmit === 'function') {
          if (submitter) form.requestSubmit(submitter);
          else form.requestSubmit();
        } else {
          HTMLFormElement.prototype.submit.call(form);
        }
      } catch (submitError) {
        if (self._setSaveState) self._setSaveState('error');
        this.notify(this.t('saveFailed') + ': ' + submitError.message, 'error');
        return Promise.reject(submitError);
      }
      return Promise.resolve(complete());
    }
    if (cfg.url) {
      // Identical calls join the request already in flight. A call with newer HTML queues behind
      // it, so the earlier response cannot replace the ETag the newer save has already adopted.
      if (this._saveInFlight && this._saveInFlight.html === html) return this._saveInFlight.promise;
      var previous = this._saveTail || Promise.resolve();
      var run = previous.catch(function () {}).then(function () { return self._ajaxSave(html, complete); });
      var entry = { html: html, promise: run };
      this._saveInFlight = entry;
      this._saveTail = run.catch(function () {});
      var clear = function () { if (self._saveInFlight === entry) self._saveInFlight = null; };
      run.then(clear, clear);
      return run;
    }
    return Promise.resolve(complete());
  };

  /** The AJAX save itself. Call save(), not this, so the queue and conflict handling apply. */
  AuroraDocs.prototype._ajaxSave = function (html, complete) {
    var self = this;
    var cfg = this.options.save || {};
    var body = new FormData();
    body.append(cfg.field || 'content', html);
    // The server cannot tell plain or email HTML from rich HTML by looking at it: name the profile.
    if (cfg.markupField) body.append(cfg.markupField, this.markup);
    body.append('id', this.options.id);
    // CMS data travels as JSON so one save carries the body and the `cms.*` keys.
    if (cfg.data !== undefined) {
      var payloadData = typeof cfg.data === 'function' ? cfg.data.call(self, html, self) : cfg.data;
      if (payloadData !== undefined && payloadData !== null) body.append('data', JSON.stringify(payloadData));
    }
    // Always name the profile in a header, even when the host has not configured a second field:
    // an endpoint can then reject content that does not match, and older endpoints ignore it.
    var headers = { 'X-Aurora-Markup': this.markup, 'X-Aurora-Markup-Version': '1' };
    var extraHeaders = typeof cfg.headers === 'function' ? cfg.headers.call(self, html, self) : cfg.headers;
    if (extraHeaders) {
      Object.keys(extraHeaders).forEach(function (name) { headers[name] = extraHeaders[name]; });
    }
    var hasHeader = function (name) {
      return Object.keys(headers).some(function (key) { return key.toLowerCase() === name; });
    };
    // The version token comes from the last GET or save. A host-provided If-Match wins, so an
    // application can manage its own preconditions without this option. Create-only saves send
    // If-None-Match instead: If-Match would make a create impossible when nothing is stored yet.
    var etag = self._saveETag || cfg.etag;
    var createOnly = cfg.ifNoneMatch;
    if (createOnly && !hasHeader('if-none-match') && !hasHeader('if-match')) {
      headers['If-None-Match'] = String(createOnly);
    }
    if (etag && !createOnly && !hasHeader('if-match') && !hasHeader('if-none-match')) {
      headers['If-Match'] = etag;
    }
    // One controller covers the request plus a host signal. destroy() aborts it, so a page that
    // removes the editor does not keep writing a draft in a response no one can see.
    var controller = null;
    var signal = cfg.signal;
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      self._saveControllers.push(controller);
      if (cfg.signal) {
        if (cfg.signal.aborted) controller.abort();
        else if (cfg.signal.addEventListener) {
          cfg.signal.addEventListener('abort', function () { controller.abort(); }, { once: true });
        }
      }
      signal = (cfg.signal && typeof AbortSignal !== 'undefined' && AbortSignal.any)
        ? AbortSignal.any([cfg.signal, controller.signal]) : controller.signal;
    }
    var release = function () {
      if (controller) self._saveControllers = self._saveControllers.filter(function (c) { return c !== controller; });
    };
    return fetch(cfg.url, {
      method: cfg.method || 'POST',
      body: body,
      credentials: 'same-origin',
      headers: headers,
      signal: signal
    })
      .then(function (r) {
        // A test double or an older fetch wrapper may expose only status/ok; an empty body is a
        // successful save unless the status or JSON says otherwise.
        var readBody = typeof r.text === 'function' ? r.text() : Promise.resolve('');
        return readBody.then(function (text) {
          var data = null;
          if (text) { try { data = JSON.parse(text); } catch (e) { /* HTML or an empty body is fine */ } }
          var responseETag = r.headers && typeof r.headers.get === 'function' ? r.headers.get('ETag') : null;
          if (r.status === 412) {
            // The reference endpoints put the current token in the body as well as in ETag; use it
            // when a proxy strips the header so the host still has something to resolve against.
            var currentETag = responseETag || (data && (data.current || data.etag)) || self._saveETag;
            if (currentETag && currentETag !== '*' && !/^W?\"/.test(currentETag)) {
              currentETag = '"' + currentETag + '"';
            }
            var info = { status: 412, etag: currentETag, html: html, response: data };
            var conflict = new Error('HTTP 412');
            conflict.status = 412;
            conflict.etag = currentETag;
            conflict.conflict = true;
            conflict.body = data;
            if (self._setSaveState) self._setSaveState('error');
            self.emit('saveconflict', info);
            if (typeof cfg.onConflict === 'function') cfg.onConflict.call(self, info, self);
            self.notify(self.t('saveConflict'), 'error');
            if (cfg.conflict === 'prompt') self._showSaveConflict(info);
            throw conflict;
          }
          if (!r.ok || (data && data.ok === false)) {
            var rejected = new Error((data && data.error) || ('HTTP ' + r.status));
            rejected.status = r.status;
            rejected.body = data;
            throw rejected;
          }
          // Only a successful save may replace the token. Adopting one from a rejected response
          // would let a later save skip the precondition that just failed.
          if (responseETag) self._saveETag = responseETag;
          return { data: data, etag: responseETag };
        });
      })
      .then(function (response) {
        return complete(response);
      }).catch(function (err) {
        release();
        if (err && err.conflict) throw err;
        if (err && (err.name === 'AbortError' || (cfg.signal && cfg.signal.aborted))) {
          if (self._setSaveState) self._setSaveState('idle');
          throw err;
        }
        if (self._setSaveState) self._setSaveState('error');
        self.notify(self.t('saveFailed') + ': ' + err.message, 'error');
        throw err;
      }).then(function (value) { release(); return value; }, function (err) { release(); throw err; });
  };

  /** Opens the opt-in conflict panel. The event/onConflict path still runs first, so a host can
   *  replace this UI by setting save.conflict to anything other than 'prompt'. */
  AuroraDocs.prototype._showSaveConflict = function (info) {
    if (this._destroyed || this._saveConflictPanel) return;
    var self = this;
    var host = (typeof document !== 'undefined' && document.body) || this.root;
    if (!host) return;
    this._conflictFocus = document.activeElement;
    var overlay = document.createElement('div');
    overlay.className = 'aurora-save-conflict';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'aurora-save-conflict-title');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;'
      + 'justify-content:center;padding:16px;background:rgba(0,0,0,.38);';
    var card = document.createElement('div');
    card.style.cssText = 'box-sizing:border-box;width:min(460px,100%);padding:18px;border-radius:10px;'
      + 'background:#fff;color:#111;box-shadow:0 18px 48px rgba(0,0,0,.3);font:14px/1.45 system-ui,sans-serif;';
    var title = document.createElement('h2');
    title.id = 'aurora-save-conflict-title';
    title.textContent = this.t('saveConflictTitle');
    title.style.cssText = 'margin:0 0 8px;font-size:18px;';
    var body = document.createElement('p');
    body.textContent = this.t('saveConflictBody');
    body.style.cssText = 'margin:0 0 14px;';
    var actions = document.createElement('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;';
    var reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = this.t('saveConflictReload');
    var overwrite = document.createElement('button');
    overwrite.type = 'button';
    overwrite.textContent = this.t('saveConflictOverwrite');
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = this.t('saveConflictCopy');
    var keep = document.createElement('button');
    keep.type = 'button';
    keep.textContent = this.t('saveConflictKeep');
    [reload, overwrite, copy, keep].forEach(function (button) {
      button.style.cssText = 'min-height:36px;padding:6px 12px;border:1px solid #bbb;border-radius:6px;'
        + 'background:#f6f6f6;color:inherit;font:inherit;cursor:pointer;';
    });
    actions.appendChild(reload);
    actions.appendChild(overwrite);
    actions.appendChild(copy);
    actions.appendChild(keep);
    card.appendChild(title);
    card.appendChild(body);
    card.appendChild(actions);
    overlay.appendChild(card);
    overlay.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); self._closeSaveConflict(true); }
    });
    keep.addEventListener('click', function () { self._closeSaveConflict(true); });
    overwrite.addEventListener('click', function () {
      // The server told us the current token; adopt only that token, then send the latest editor
      // contents. The old local token is intentionally replaced before the retry.
      self._saveETag = info.etag || self._saveETag;
      self._closeSaveConflict(false);
      self.save().catch(function () {});
    });
    copy.addEventListener('click', function () {
      copy.disabled = true;
      self._saveCopy().then(function () {
        self._closeSaveConflict(false);
      }).catch(function (err) {
        copy.disabled = false;
        self.notify(self.t('saveCopyFailed') + ': ' + err.message, 'error');
      });
    });
    reload.addEventListener('click', function () {
      reload.disabled = true;
      self._reloadSaveConflict(info).then(function () {
        self._closeSaveConflict(false);
      }).catch(function (err) {
        reload.disabled = false;
        self.notify(self.t('saveConflictReloadFailed') + ': ' + err.message, 'error');
      });
    });
    host.appendChild(overlay);
    this._saveConflictPanel = overlay;
    try { reload.focus(); } catch (e) { /* focus is best effort */ }
  };

  /** Saves the current draft under a fresh id, so choosing not to overwrite the server copy still
   *  keeps the writer's work. A copy never carries the original If-Match/If-None-Match. */
  AuroraDocs.prototype._saveCopy = function () {
    var self = this;
    var cfg = this.options.save || {};
    var html = this.getHTML();
    var copyId = String(this.options.id || 'document') + '-copy-' + Date.now().toString(36);
    var body = new FormData();
    body.append(cfg.field || 'content', html);
    if (cfg.markupField) body.append(cfg.markupField, this.markup);
    body.append('id', copyId);
    var headers = { 'X-Aurora-Markup': this.markup, 'X-Aurora-Markup-Version': '1' };
    var extra = typeof cfg.headers === 'function' ? cfg.headers.call(self, html, self) : cfg.headers;
    if (extra) Object.keys(extra).forEach(function (name) { headers[name] = extra[name]; });
    Object.keys(headers).forEach(function (name) {
      if (/^(if-match|if-none-match)$/i.test(name)) delete headers[name];
    });
    return fetch(cfg.url, {
      method: cfg.method || 'POST', body: body, credentials: 'same-origin', headers: headers
    }).then(function (response) {
      return (typeof response.text === 'function' ? response.text() : Promise.resolve('')).then(function (text) {
        var data = null;
        if (text) { try { data = JSON.parse(text); } catch (e) {} }
        if (!response.ok || (data && data.ok === false)) {
          throw new Error((data && data.error) || ('HTTP ' + response.status));
        }
        self.emit('savecopy', { id: copyId, html: html, response: data });
        self.notify(self.t('saveCopySaved'), 'ok');
        return copyId;
      });
    });
  };

  /** Closes the panel, optionally returning focus to the element that opened it. */
  AuroraDocs.prototype._closeSaveConflict = function (restoreFocus) {
    var panel = this._saveConflictPanel;
    this._saveConflictPanel = null;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    if (restoreFocus && this._conflictFocus && this._conflictFocus.focus) {
      try { this._conflictFocus.focus(); } catch (e) { /* the element may be gone */ }
    }
    this._conflictFocus = null;
  };

  /** GETs the server copy for the conflict panel's Reload action. */
  AuroraDocs.prototype._reloadSaveConflict = function (info) {
    var self = this;
    var cfg = this.options.save || {};
    var url = cfg.conflictUrl || cfg.url;
    if (!url) return Promise.reject(new Error('No conflict URL'));
    var target = new URL(url, (typeof location !== 'undefined' && location.href) || 'http://localhost/');
    target.searchParams.set('id', this.options.id);
    var headers = {};
    if (cfg.headers && typeof cfg.headers === 'object') {
      Object.keys(cfg.headers).forEach(function (name) {
        if (!/^(if-match|if-none-match|content-type)$/i.test(name)) headers[name] = cfg.headers[name];
      });
    }
    return fetch(target.toString(), { credentials: 'same-origin', cache: 'no-store', headers: headers })
      .then(function (r) {
        return r.text().then(function (text) {
          var data = null;
          if (text) { try { data = JSON.parse(text); } catch (e) { /* plain HTML response */ } }
          if (!r.ok || (data && data.ok === false)) {
            throw new Error((data && data.error) || ('HTTP ' + r.status));
          }
          var html = data && typeof data.html === 'string' ? data.html : text;
          if (!html) throw new Error('Empty document');
          var etag = (r.headers && r.headers.get('ETag'))
            || (data && (data.checksum || data.etag)) || info.etag || self._saveETag;
          if (etag && etag !== '*' && !/^W?\"/.test(etag)) etag = '"' + etag + '"';
          self.setHTML(html);
          self._savedHTML = self.getHTML();
          self._saveETag = etag || null;
          if (self._setSaveState) self._setSaveState('saved');
          self._setDirty(false);
          if (typeof self._clearDraft === 'function') self._clearDraft();
          self.emit('savereload', { html: self._savedHTML, etag: self._saveETag });
          self.notify(self.t('saveReloaded'), 'ok');
          return self._savedHTML;
        });
      });
  };

  /** Opt-in BroadcastChannel notice: other tabs can warn, but never silently change this tab's
   *  ETag. A dirty tab keeps its draft and discovers the newer version at its next 412. */
  AuroraDocs.prototype._initSaveChannel = function () {
    var self = this;
    var cfg = this.options.save || {};
    if (!cfg.crossTab || this._saveChannel || typeof BroadcastChannel === 'undefined') return;
    try {
      this._saveChannel = new BroadcastChannel('auroradocs-save:' + this.options.id);
      this._saveChannel.onmessage = function (event) {
        var data = event && event.data;
        if (!data || data.type !== 'saved' || data.source === self.uid || self._destroyed) return;
        self._remoteETag = data.etag || null;
        self.emit('remotesave', { etag: self._remoteETag, html: data.html || '', id: self.options.id });
        self.notify(self.t(self._dirty ? 'saveRemoteDirty' : 'saveRemote'), self._dirty ? 'error' : 'info', 7000);
      };
    } catch (e) {
      this._saveChannel = null;
    }
  };

  AuroraDocs.prototype._announceSave = function (response) {
    if (!this._saveChannel || !response || !response.etag) return;
    try {
      this._saveChannel.postMessage({
        type: 'saved', id: this.options.id, source: this.uid,
        etag: response.etag, html: this._savedHTML || ''
      });
    } catch (e) { /* a closing channel must not make the save fail */ }
  };

  AuroraDocs.prototype.undo = function () {
    this._pushHistory();
    if (this._historyIndex > 0) {
      this._historyIndex--;
      this._applySnapshot(this._history[this._historyIndex]);
    }
    this.afterEdit();
  };
  AuroraDocs.prototype.redo = function () {
    if (this._historyIndex < this._history.length - 1) {
      this._historyIndex++;
      this._applySnapshot(this._history[this._historyIndex]);
      this.afterEdit();
    }
  };

  /** A history entry: the content and the profile it was written in, so undoing a switch
   *  restores the profile as well as the words. */
  AuroraDocs.prototype._snapshot = function () {
    return { html: this._contentHTML(), markup: this.markup };
  };

  /** The editable's HTML without editor chrome (column-resize handles), as it is saved. */
  AuroraDocs.prototype._contentHTML = function () {
    var copy = this.editable.cloneNode(true);
    copy.querySelectorAll('.aurora-col-handle').forEach(function (h) { h.remove(); });
    // Editor UI (for example the alt-text prompts) is marked with data-aurora-ui and never saved.
    copy.querySelectorAll('[data-aurora-ui]').forEach(function (n) { n.remove(); });
    return copy.innerHTML;
  };

  AuroraDocs.prototype._pushHistory = function () {
    if (this.mode !== 'wysiwyg') return;
    var current = this._snapshot();
    var top = this._history[this._historyIndex];
    if (top && top.html === current.html && top.markup === current.markup) return;
    this._history.splice(this._historyIndex + 1);
    this._history.push(current);
    if (this._history.length > this.options.history) this._history.shift();
    this._historyIndex = this._history.length - 1;
  };
  AuroraDocs.prototype._applySnapshot = function (entry) {
    // Entries from before this change were the HTML string alone.
    var html = typeof entry === 'string' ? entry : entry.html;
    if (entry && entry.markup && entry.markup !== this.markup) this._applyMarkupProfile(entry.markup);
    AuroraDocs.setHTML(this.editable, html);
    this._imgCount = this.editable.querySelectorAll('img').length;
    // Restored content has no handles yet: rebuild them for the restored tables.
    if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
  };

  /* ---------- state, events and plugin-facing API ---------- */

  AuroraDocs.prototype.on = function (evt, fn) {
    (this._listeners[evt] = this._listeners[evt] || []).push(fn);
    return this;
  };
  AuroraDocs.prototype.off = function (evt, fn) {
    var list = this._listeners[evt];
    if (list) this._listeners[evt] = list.filter(function (f) { return f !== fn; });
    return this;
  };
  AuroraDocs.prototype.emit = function (evt, data) {
    var list = (this._listeners[evt] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try { if (list[i].call(this, data, this) === false) return false; }
      catch (err) { console.error('AuroraDocs listener "' + evt + '" failed:', err); }
    }
    return true;
  };

  AuroraDocs.prototype.t = function (key, vars) {
    var s = this._strings[key] !== undefined ? this._strings[key] : (DEFAULT_STRINGS[key] || key);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  };

  /** Watches data-theme on <body> and the system colour scheme so a theme: 'auto' editor follows live. */
  AuroraDocs.prototype._watchPageTheme = function () {
    if (!global.document || !global.document.body) return;
    var self = this;
    function follow() {
      // Only while the editor still follows the page; setTheme(<name>) opts out.
      if (self.options.theme === 'auto') self.setTheme('auto');
    }
    if (!this._pageThemeObserver && global.MutationObserver) {
      this._pageThemeObserver = new global.MutationObserver(follow);
      this._pageThemeObserver.observe(global.document.body, { attributes: true, attributeFilter: ['data-theme'] });
    }
    if (!this._pageThemeMedia && global.matchMedia) {
      var mq = global.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', follow);
      else if (mq.addListener) mq.addListener(follow);
      this._pageThemeMedia = { mq: mq, fn: follow };
    }
  };

  AuroraDocs.prototype.setTheme = function (theme, styles) {
    var resolved = theme === 'auto' ? AuroraDocs.pageTheme() : normalizeTheme(theme);
    this.options.theme = theme;
    this.root.classList.remove('aurora-theme-light', 'aurora-theme-dark', 'aurora-theme-hc', 'aurora-theme-custom');
    this.root.classList.add('aurora-theme-' + resolved);
    if (theme === 'auto') this._watchPageTheme();
    if (isPlainObject(styles)) {
      Object.keys(styles).forEach(function (k) { this.root.style.setProperty(k, styles[k]); }, this);
      this._toastVars = Object.assign({}, this._toastVars || {}, toastStyleVars(styles));
    }
    if (this._syncToastLook) this._syncToastLook();
    if (this._saveUIState) this._saveUIState();
    return this;
  };

  AuroraDocs.prototype.setMode = function (mode) {
    if (mode === this.mode) return this;
    var self = this;
    if (mode === 'code') {
      var html = this.getHTML(true);
      return this._ensureSource().then(function () {
        self.mode = 'code';
        self.editable.hidden = true;
        self._sourceShow(true);
        self._sourceSet(html);
        self.root.classList.add('aurora-is-code');
        self._updateState();
        if (self._updateToolbarMode) self._updateToolbarMode();
        self.emit('modechange', 'code');
        self._sourceFocus();
        return self;
      });
    }
    var source = this._sourceGet();
    this._sourceShow(false);
    this.mode = 'wysiwyg';
    this.editable.hidden = false;
    this._setEditableHTML(source);
    this.root.classList.remove('aurora-is-code');
    this.afterEdit();
    if (this._updateToolbarMode) this._updateToolbarMode();
    this.emit('modechange', 'wysiwyg');
    return Promise.resolve(this);
  };

  /**
   * Runs a command by name, as a toolbar button would: focus, enablement and the code-view rule
   * are the same, so a host page can open a plugin dialog or trigger an editor action without
   * reaching into the private command map.
   *
   *   editor.runCommand('templates');
   *
   * Throws for an unknown name, because a typo should fail loudly rather than do nothing.
   */
  AuroraDocs.prototype.runCommand = function (name) {
    var cmd = this.commands.get(name);
    if (!cmd) throw new Error('AuroraDocs: unknown command "' + name + '"');
    this._runCommand(cmd, null);
    return this;
  };

  /** Insert sanitised HTML at the caret (or into the source in code view). */
  AuroraDocs.prototype.insertHTML = function (html, opts) {
    if (!(opts && opts.quiet)) this._warnContentLoss(html, 'insertHTML');
    if (this.mode === 'code') { this._sourceReplaceSelection(html); this.afterEdit(); return; }
    // A plain-text document takes text, not markup: the paste is read for its words and its lines.
    if (this.markup === 'plain') { this._insertPlainText(plainTextFrom(html)); return; }
    var tpl = make('template');
    AuroraDocs.setHTML(tpl, this._markupOut(html));
    this.insertNode(tpl.content);
  };

  /** Inserts text as text: lines separated by <br>, never markup. */
  AuroraDocs.prototype._insertPlainText = function (text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/\u200B/g, '').split('\n');
    var frag = document.createDocumentFragment();
    lines.forEach(function (line, idx) {
      if (idx) frag.appendChild(make('br'));
      frag.appendChild(document.createTextNode(line));
    });
    this.insertNode(frag);
  };

  /** Insert a DOM node or DocumentFragment at the caret. Blocks go after the current block. */
  AuroraDocs.prototype.insertNode = function (node) {
    var range = this._ensureRange();
    if (!range) return;
    this._pushHistory();
    var isBlock = node.nodeType === 1 && /^(TABLE|FIGURE|UL|OL|BLOCKQUOTE|PRE|DIV|P|H[1-6])$/.test(node.nodeName);
    if (node.nodeType === 11) isBlock = node.firstChild && node.firstChild.nodeType === 1 && isBlockTag(node.firstChild.nodeName);
    if (isBlock) {
      this._insertBlock(node);
    } else {
      // Take the caret anchor BEFORE inserting: inserting a DocumentFragment empties it,
      // so afterwards its lastChild is gone and setStartAfter() would throw.
      var anchor = node.nodeType === 11 ? node.lastChild : node;
      range.deleteContents();
      range.insertNode(node);
      var sel = window.getSelection();
      var r = document.createRange();
      if (anchor && anchor.parentNode) r.setStartAfter(anchor);
      else r.setStart(range.endContainer, range.endOffset);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      this._savedRange = r.cloneRange();
    }
    // A pasted or dropped picture changes the count without an input event; record it so a later
    // deletion is still detected by the sweep guard.
    this._imgCount = this.editable.querySelectorAll('img').length;
    this.afterEdit();
  };

  /**
   * Whether a command survives `markup: 'plain'`. Plain text is a whitelist: a command stays only
   * by declaring `plainSafe: true` (the file, history and view commands do), so a plugin that
   * registers a markup-inserting button after init cannot put it back on the plain bar. An explicit
   * `features` flag in the options still wins, as it does over the rest of the profile.
   */
  AuroraDocs.prototype._plainAllowed = function (cmd) {
    if (this.markup !== 'plain') return true;
    if (!cmd) return false;
    return !!cmd.plainSafe || PLAIN_SAFE.indexOf(cmd.name) >= 0 || this.options.features[cmd.name] === true;
  };

  /** Turns off every registered command the plain profile did not keep. */
  AuroraDocs.prototype._applyPlainProfile = function () {
    var self = this;
    if (this.markup !== 'plain') return;
    this.commands.forEach(function (cmd) {
      if (!self._plainAllowed(cmd)) self.features[cmd.name] = false;
    });
  };

  /** Adds a toolbar command, or a context menu hook, from a plugin. */
  AuroraDocs.prototype.addCommand = function (def) {
    if (!def || !def.name) throw new Error('addCommand needs a name');
    var cmd = Object.assign({ group: 'plugin', type: 'button' }, def);
    this.commands.set(cmd.name, cmd);
    // A command registered after init (a lazy plugin, a host script) follows the profile too.
    if (!this._plainAllowed(cmd)) this.features[cmd.name] = false;
    if (this._ready) this._renderToolbar();
    return cmd;
  };
  AuroraDocs.prototype.addButton = AuroraDocs.prototype.addCommand;

  AuroraDocs.prototype.removeCommand = function (name) {
    this.commands.delete(name);
    if (this._ready) this._renderToolbar();
  };

  AuroraDocs.prototype.hasCommand = function (name) { return this.commands.has(name) && this.features[name] !== false; };

  /** Turns a feature on or off at runtime (toolbar button and shortcut). */
  AuroraDocs.prototype.setFeature = function (name, enabled) {
    this.features[name] = !!enabled;
    // Built-in tools call this while they initialise, before the bar exists in its final form; the
    // render at the end of init already reflects the change.
    if (this._ready) this._renderToolbar();
    return this;
  };

  /**
   * Switches the document language at run time: 'html', 'plain' or 'email'.
   *
   * The toolbar is rebuilt for the new profile and the document is rewritten in it: a switch to
   * 'plain' drops the formatting, and switching back cannot bring it back. Options passed to
   * create() still win, so an explicit `features` flag is kept across the switch.
   */
  /**
   * What a switch to `next` would discard, or null when it discards nothing. Reported before the
   * document is rewritten, so a guard can cancel the switch: plain text flattens formatting and
   * blocks, email drops media and the class, id, srcset and sizes attributes.
   */
  /** The formatting, media and attributes `html` would lose if it were written as `next`, or null. */
  AuroraDocs.prototype._lossesIn = function (html, next) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html || '');
    var count = function (selector) { return tpl.content.querySelectorAll(selector).length; };
    var change = { formatting: 0, media: 0, attributes: 0 };
    if (next === 'plain') {
      change.formatting = count('b,strong,i,em,u,s,strike,sub,sup,code,a,table,ul,ol,li,blockquote,pre,h1,h2,h3,h4,h5,h6,hr');
      change.media = count('img,picture,video,audio,iframe,object,embed');
    } else if (next === 'email') {
      change.media = count('picture,video,audio,iframe,object,embed');
      change.attributes = count('[class],[id],[srcset],[sizes]');
      // Inline declarations an email client would drop: positioning, transforms, flex/grid and
      // anything else outside the kept set. Counting them makes the report name styling loss.
      var styling = 0;
      Array.prototype.forEach.call(tpl.content.querySelectorAll('[style]'), function (el) {
        var raw = el.getAttribute('style') || '';
        var declared = raw.split(';').filter(function (d) { return d.indexOf(':') > 0; }).length;
        var kept = emailStyle(raw);
        var keptCount = kept ? kept.split(';').length : 0;
        if (keptCount < declared) styling += declared - keptCount;
      });
      change.styling = styling;
    }
    return change.formatting || change.media || change.attributes || (change.styling || 0) ? change : null;
  };

  /**
   * Reports content handed to setHTML()/insertHTML() that the current profile cannot keep. The
   * 'markuploss' event carries { source, change } so a host can refuse the content itself.
   */
  /**
   * Browsers without contenteditable="plaintext-only" (Firefox, for example) can still add
   * formatting through their own shortcuts. When they do, flatten the edit at once and keep the
   * caret where it was, so the plain profile is a property of the document on every engine.
   */
  AuroraDocs.prototype._enforcePlainMarkup = function () {
    if (this.markup !== 'plain' || !this.editable || this._plainSweeping) return;
    // A DOM query avoids serialising the whole document on every keystroke; only the flattening
    // path below needs the HTML string.
    if (!this.editable.querySelector('b,strong,i,em,u,s,strike,sub,sup,code,span,div,table,img,h1,h2,h3,h4,h5,h6,a,ul,ol,li,blockquote,pre')) return;
    var sel = window.getSelection();
    var offset = null, node, seen = 0;
    if (sel && sel.rangeCount && this.editable.contains(sel.getRangeAt(0).startContainer)) {
      var range = sel.getRangeAt(0);
      var walker = document.createTreeWalker(this.editable, NodeFilter.SHOW_TEXT, null);
      offset = 0;
      while ((node = walker.nextNode())) {
        if (node === range.startContainer) { offset = seen + range.startOffset; break; }
        seen += node.nodeValue.length;
      }
      if (offset === null) offset = seen;
    }
    this._plainSweeping = true;
    try {
      AuroraDocs.setHTML(this.editable, plainMarkup(this._contentHTML()));
      this._imgCount = 0;
      this._normaliseRoot();
      if (offset != null) {
        var r = document.createRange(), acc = 0, placed = false;
        var texts = document.createTreeWalker(this.editable, NodeFilter.SHOW_TEXT, null), t;
        while ((t = texts.nextNode())) {
          if (acc + t.nodeValue.length >= offset) { r.setStart(t, Math.max(0, offset - acc)); r.collapse(true); placed = true; break; }
          acc += t.nodeValue.length;
        }
        if (!placed) { r.selectNodeContents(this.editable); r.collapse(false); }
        sel.removeAllRanges();
        sel.addRange(r);
        this._savedRange = r.cloneRange();
      }
    } finally {
      this._plainSweeping = false;
    }
  };

  AuroraDocs.prototype._warnSanitizeLoss = function (report, source) {
    if (!report || !report.changed) return null;
    this.emit('sanitizeloss', { source: source, report: report });
    var key = source + ':' + JSON.stringify(report.counts);
    var now = Date.now();
    this._sanitizeNotice = this._sanitizeNotice || { key: '', at: 0 };
    if (this._sanitizeNotice.key !== key || now - this._sanitizeNotice.at > 4000) {
      this._sanitizeNotice = { key: key, at: now };
      var total = 0;
      Object.keys(report.counts).forEach(function (k) { total += report.counts[k]; });
      this.notify('Sanitizer removed ' + total + ' item(s) from ' + source + '.', 'error', 8000);
    }
    return report;
  };

  AuroraDocs.prototype._warnContentLoss = function (html, source) {
    if (!this.editable || !html) return null;
    var change = this._lossesIn(html, this.markup);
    if (!change) return null;
    change.from = this.markup;
    change.to = this.markup;
    change.autosave = !!this.options.autosave;
    change.drafts = !!this.options.drafts;
    this.emit('markuploss', { source: source, change: change });
    // Every event carries the report; a repeated identical toast is throttled so a host that
    // writes content in a loop does not bury the page in warnings.
    var key = source + ':' + JSON.stringify(change);
    var now = Date.now();
    this._lossNotice = this._lossNotice || { key: '', at: 0 };
    if (this._lossNotice.key !== key || now - this._lossNotice.at > 4000) {
      this._lossNotice = { key: key, at: now };
      this.notify(this.t('markupContentLossWarn', { source: source }), 'error', 8000);
    }
    return change;
  };

  AuroraDocs.prototype._markupLosses = function (next) {
    if (next === this.markup || !this.editable) return null;
    var source = this.mode === 'code' ? this._sourceGet() : this._contentHTML();
    var change = this._lossesIn(source, next);
    if (!change) return null;
    change.from = this.markup;
    change.to = next;
    // Autosave and drafts write the converted document on the next tick, so a guard can tell the
    // host which stored copies will lose the formatting too.
    change.autosave = !!this.options.autosave;
    change.drafts = !!this.options.drafts;
    return change;
  };

  /** Sets the profile, its features and the UI around it, without touching the content. */
  AuroraDocs.prototype._applyMarkupProfile = function (next) {
    var previous = this.markup;
    this.markup = next;
    this.options.markup = next;
    this.features = merge(merge(FEATURE_DEFAULTS, markupFeatures(next)), this.options.features);
    // Plain text keeps only the commands that opted in, not just the core ones the profile lists.
    this._applyPlainProfile();
    if (!this.editable || !this.root) return this;
    this.root.setAttribute('data-markup', next);
    this._applyEditingSurface();
    // A plugin may exist only in some profiles (forms in HTML, for example). Initialize or unload
    // it before the core commands are refreshed, so the new bar reflects the new profile.
    this._syncPluginsForMarkup();
    // Re-registering the core commands is what brings a command the profile turned off back.
    if (typeof this._refreshCoreCommands === 'function') {
      this._refreshCoreCommands();
      // Re-registration gives a grouped command back its place on the bar. Grouping again hides the
      // members the menus own, so switching profiles cannot leave Image or Table on the bar beside
      // the Insert menu that also lists them.
      if (this.options.toolbarMenus && !this._ribbonOn() && !this._toolbarGroups()
        && this._groupToolbar()) this._renderToolbar();
    }
    if (previous && previous !== next) this.emit('markup', { from: previous, to: next });
  };

  /**
   * Rewrites the content for `next` and records both sides in history, so the switch can be undone.
   * `opts.quiet` skips the persistence warning (used once the caller has already warned).
   */
  AuroraDocs.prototype._commitMarkup = function (next, change, opts) {
    if (next === this.markup) return this;
    // Capture the document and the profile it is in before anything is rewritten: undo restores both.
    this._pushHistory();
    this._applyMarkupProfile(next);
    if (!this.editable || !this.root) return this;
    // In source view the source owns the document, including edits the WYSIWYG copy behind it has
    // not seen. Rewriting the editable there would leave the visible HTML in the old profile and
    // discard what was typed, so the source is rewritten and the hidden copy is brought into step.
    var rewritten = this.mode === 'code' ? this._markupOut(this._sourceGet()) : this._markupOut(this._contentHTML());
    if (this.mode === 'code') {
      this._sourceSet(rewritten);
      this._setEditableHTML(rewritten);
      this._imgCount = this.editable.querySelectorAll('img').length;
    } else {
      AuroraDocs.setHTML(this.editable, rewritten);
      this._normaliseRoot();
      if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
    }
    this._pushHistory();
    this.afterEdit();
    // An unguarded switch that autosave or a draft will write out leaves the writer with no report
    // at all, so say once that the stored copies now hold the converted document.
    if (change && !(opts && opts.quiet) && !(change.guarded)
      && (change.autosave || change.drafts)) {
      this.notify(this.t('markupPersistWarn'), 'error', 8000);
    }
    return this;
  };

  AuroraDocs.prototype.setMarkup = function (mode) {
    var next = normalizeMarkup(mode);
    if (next === this.markup) return this;
    var change = this._markupLosses(next);
    // A switch that would discard formatting asks first when the host opted in, and a callback that
    // returns false cancels it. Both run before anything is rewritten, so cancelling changes nothing.
    // With confirmMarkup: 'dialog' the editor's own dialog is async; requestMarkup() owns that path.
    if (change && this.options.confirmMarkup === 'dialog') {
      if (typeof this.requestMarkup === 'function') this.requestMarkup(next);
      return this;
    }
    if (change && this.options.confirmMarkup && typeof window.confirm === 'function'
      && !window.confirm(this.t('markupConfirm'))) return this;
    if (change && typeof this.options.onMarkupChange === 'function'
      && this.options.onMarkupChange.call(this, change, this) === false) return this;
    if (change) change.guarded = !!(this.options.confirmMarkup
      || typeof this.options.onMarkupChange === 'function');
    return this._commitMarkup(next, change);
  };

  /**
   * The awaitable form of setMarkup(): with confirmMarkup: 'dialog' it asks in the editor's own
   * dialog; a function value may return a promise. Resolves true when the switch was applied.
   */
  AuroraDocs.prototype.requestMarkup = function (mode) {
    var self = this;
    var next = normalizeMarkup(mode);
    if (next === this.markup) return Promise.resolve(true);
    var change = this._markupLosses(next);
    if (!change) { this._commitMarkup(next, null); return Promise.resolve(true); }
    var ask = this.options.confirmMarkup;
    var decided;
    if (typeof ask === 'function') decided = ask.call(this, change, this);
    else if (ask === 'dialog' && typeof this.openModal === 'function' && this.getModalBuilder('markupconfirm')) {
      decided = new Promise(function (resolve) {
        self.openModal('markupconfirm', { message: self.t('markupConfirm'), onClose: function (result) { resolve(result === true); } });
      });
    } else if (typeof window.confirm === 'function') decided = window.confirm(this.t('markupConfirm'));
    else decided = true;
    return Promise.resolve(decided).then(function (ok) {
      if (ok === false) return false;
      if (typeof self.options.onMarkupChange === 'function'
        && self.options.onMarkupChange.call(self, change, self) === false) return false;
      change.guarded = true;
      self._commitMarkup(next, change);
      return true;
    });
  };

  AuroraDocs.prototype.registerShortcut = function (combo, fn) {
    this._extraKeys.push({ combo: normaliseCombo(combo), fn: fn });
  };

  AuroraDocs.prototype.addPasteHandler = function (fn) { this._pasteHandlers.push(fn); };

  /** Writes into the left notification slot, or the right slot (after the dirty indicator). */
  AuroraDocs.prototype.setStatus = function (side, content) {
    if (side === 'wide') {
      this.statusWide.textContent = '';
      this.statusWide.hidden = content === null || content === undefined;
      if (typeof content === 'string') this.statusWide.textContent = content;
      else if (content) this.statusWide.appendChild(content);
      return;
    }
    var out = side === 'right' ? this.statusExtra : this.statusLeft;
    out.textContent = '';
    if (content === null || content === undefined) return;
    if (typeof content === 'string') out.textContent = content;
    else out.appendChild(content);
  };

  /** Lock the left slot (e.g. for the search bar). While locked, notify() messages are not shown. */
  AuroraDocs.prototype.lockStatus = function (owner) { this._statusLock = owner || null; };

  /** Shows a message in the left status slot. type: 'info' | 'ok' | 'error'. */
  AuroraDocs.prototype.notify = function (message, type, timeout) {
    var self = this;
    if (this._statusLock) { return; }
    this.setStatus('left', message);
    this.statusLeft.className = 'aurora-left' + (type === 'error' ? ' aurora-notice-error' : type === 'ok' ? ' aurora-notice-ok' : '');
    clearTimeout(this._notifyTimer);
    this._notifyTimer = setTimeout(function () {
      self.statusLeft.className = 'aurora-left';
      if (!self._destroyed) self.setStatus('left', '');
    }, timeout || 4000);
  };

  AuroraDocs.prototype.afterEdit = function () {
    if (this._destroyed) return;
    // Build the sanitised HTML once and reuse it: the dirty check and the change payload both need
    // it, and sanitising is the expensive part of an edit in a long document.
    var html = this.getHTML();
    this._checkDirty(html);
    this.emit('change', { html: html });
    if (typeof this.options.onChange === 'function') this.options.onChange.call(this, this);
    this._updateState();
  };

  /** Sets the dirty state. `html` is the already-sanitised content when the caller has it. */
  AuroraDocs.prototype._checkDirty = function (html) {
    var dirty = (html === undefined ? this.getHTML() : html) !== this._savedHTML;
    if (dirty !== this._dirty) this._setDirty(dirty);
  };

  AuroraDocs.prototype._setDirty = function (flag) {
    this._dirty = flag;
    this._updateState();
  };

  /** Refreshes the save button colour and the right-hand status slot. */
  AuroraDocs.prototype._updateState = function () {
    if (!this.root) return;
    var saveBtn = this.toolbar && this.toolbar.querySelector('[data-cmd="save"]');
    if (saveBtn) {
      saveBtn.classList.toggle('aurora-save-dirty', this._dirty);
      saveBtn.classList.toggle('aurora-save-clean', !this._dirty);
    }
    if (this._syncSaveButton) this._syncSaveButton();
    this.root.classList.toggle('aurora-is-dirty', this._dirty);
    this.statusDirty.textContent = this._dirty ? this.t('unsaved') + (this.statusExtra.textContent ? ' · ' : '') : '';
    this.emit('state', { dirty: this._dirty });
  };

  AuroraDocs.prototype.hasFocus = function () { return document.activeElement === this.editable; };

  /* ---------- events (set up in init) ---------- */

  AuroraDocs.prototype._bindEvents = function () {
    var self = this;
    var ed = this.editable;
    this._imgCount = ed.querySelectorAll('img').length;

    ed.addEventListener('input', function (e) {
      clearTimeout(self._dirtyTimer);
      self._dirtyTimer = setTimeout(function () { self._dirtyTimer = null; self._pushHistory(); }, 400);
      // Deleting a picture (Backspace, cut, undo) leaves its frame behind. Sweeping only when the
      // number of pictures changed keeps an ordinary keystroke from rewriting every figure.
      if (self.editable.querySelectorAll('img').length !== self._imgCount) self._sweepFigures();
      // Plain typing does not need a DOM scan: only an input that formats, pastes or drops can
      // introduce markup, and an event without an inputType (a script dispatching one) is checked
      // as before. This keeps the plain hot path free of per-keystroke serialisation.
      if (self.markup === 'plain' && (!e || !e.inputType || /^format|^insertFrom(?:Paste|Drop|Composition)/i.test(e.inputType))) {
        self._enforcePlainMarkup();
      }
      if (self.options.smartTypography && e && e.inputType === 'insertText' && !e.isComposing
        && typeof e.data === 'string' && e.data.length === 1) {
        self._applySmartTypography(e.data);
      }
      self.afterEdit();
    });
    // A picture whose source cannot load gets a dashed outline, so a dead image is visible while
    // editing. The class carries the editor prefix, so the sanitiser drops it from saved HTML.
    ed.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t.nodeName === 'IMG') t.classList.add('aurora-img-broken');
    }, true);
    ed.addEventListener('load', function (e) {
      var t = e.target;
      if (t && t.nodeName === 'IMG') t.classList.remove('aurora-img-broken');
    }, true);
    ed.addEventListener('focus', function () {
      self.emit('focus', self);
      if (typeof self.options.onFocus === 'function') self.options.onFocus.call(self, self);
    });
    ed.addEventListener('blur', function () {
      self.emit('blur', self);
      if (typeof self.options.onBlur === 'function') self.options.onBlur.call(self, self);
    });
    ed.addEventListener('paste', function (e) { self._onPaste(e); });
    ed.addEventListener('copy', function (e) { self._onCopy(e); });
    ed.addEventListener('keydown', function (e) {
      // Ctrl/Cmd+Shift+V: the browser fires paste next, so flag it as plain text.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'v' || e.key === 'V')) self._pastePlain = true;
      // Space and Enter end a typed value; autolink it before the character is inserted so the
      // caret stays after the new anchor. Modifier combinations are left to shortcuts.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === ' ' || e.key === 'Enter')) {
        if (self._autolinkBeforeCaret()) setTimeout(function () { self.afterEdit(); }, 0);
      }
    });
    ed.addEventListener('drop', function (e) { self._onDrop(e); });
    ed.addEventListener('keydown', function (e) { self._onEditorKeydown(e); });
    ed.addEventListener('mousedown', function (e) { self._onCellMouseDown(e); });
    // Column-width handles are optional: the module adds them only when it is loaded.
    if (typeof self._initColumnResize === 'function') self._initColumnResize();
    ed.addEventListener('contextmenu', function (e) { self._onContextMenu(e); });
    this.sourceArea.addEventListener('input', function () { self.afterEdit(); });

    // Shortcuts are handled at root level so they work in code view as well.
    this.root.addEventListener('keydown', function (e) { self._onRootKeydown(e); });

    this._onSelectionChange = function () {
      if (self._destroyed || self.mode !== 'wysiwyg') return;
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      var r = sel.getRangeAt(0);
      if (self.editable.contains(r.commonAncestorContainer)) {
        self._savedRange = r.cloneRange();
        self._scheduleStateUpdate();
      }
    };
    document.addEventListener('selectionchange', this._onSelectionChange);

    // Keep the status bar placement in sync with content and viewport changes.
    this._resizeHandler = function () {
      self._closePopover();
      if (self._markTooltipEdges) self._markTooltipEdges();
      if (self._applyMobileToolbar) self._applyMobileToolbar();
      if (self._layoutRibbonPanels) self._layoutRibbonPanels();
      if (self._layoutFlatToolbar) self._layoutFlatToolbar();
    };
    window.addEventListener('resize', this._resizeHandler);
  };

  AuroraDocs.prototype._scheduleStateUpdate = function () {
    if (this._stateFrame) return;
    var self = this;
    this._stateFrame = requestAnimationFrame(function () {
      self._stateFrame = null;
      self._updateButtonStates();
      self._updateFontIndicator();
      if (self._syncRibbonContext) self._syncRibbonContext();
    });
  };

  /* ---------- range helpers ---------- */

  AuroraDocs.prototype._currentRange = function () {
    var sel = window.getSelection();
    if (sel && sel.rangeCount) {
      var r = sel.getRangeAt(0);
      if (this.editable.contains(r.commonAncestorContainer)) return r.cloneRange();
    }
    if (this._savedRange && this.editable.contains(this._savedRange.commonAncestorContainer)) {
      return this._savedRange.cloneRange();
    }
    return null;
  };

  /** Returns a Range inside the editable. Creates one at the end if there is no selection. */
  AuroraDocs.prototype._ensureRange = function () {
    var r = this._currentRange();
    if (r) return r;
    this.editable.focus({ preventScroll: true });
    r = document.createRange();
    r.selectNodeContents(this.editable);
    r.collapse(false);
    return r;
  };

  AuroraDocs.prototype._setSelectionRange = function (range) {
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    this._savedRange = range.cloneRange();
  };

  AuroraDocs.prototype._restoreRange = function () {
    if (!this._savedRange) return;
    if (!this.editable.contains(this._savedRange.commonAncestorContainer)) return;
    this.editable.focus({ preventScroll: true });
    this._setSelectionRange(this._savedRange.cloneRange());
  };

  AuroraDocs.prototype._insertBlock = function (node) {
    var range = this._ensureRange();
    var anchor = range.startContainer;
    if (anchor.nodeType === 3) anchor = anchor.parentNode;
    while (anchor && anchor.parentNode !== this.editable && anchor !== this.editable) anchor = anchor.parentNode;
    var after = document.createElement('p');
    after.appendChild(document.createElement('br'));
    if (anchor && anchor !== this.editable) {
      if (anchor.nextSibling) this.editable.insertBefore(node, anchor.nextSibling);
      else this.editable.appendChild(node);
    } else {
      this.editable.appendChild(node);
    }
    var last = node.nodeType === 11 ? node.lastChild : node;
    if (last && last.parentNode === this.editable) {
      this.editable.insertBefore(after, last.nextSibling);
    } else {
      this.editable.appendChild(after);
    }
    var r = document.createRange();
    r.setStart(after, 0);
    r.collapse(true);
    this._setSelectionRange(r);
    this.afterEdit();
  };

  /** Puts loose text and inline nodes at the top level into paragraphs. */
  AuroraDocs.prototype._normaliseRoot = function () {
    var ed = this.editable;
    var child = ed.firstChild;
    var run = null;
    while (child) {
      var next = child.nextSibling;
      var inline = child.nodeType === 3 || (child.nodeType === 1 && !isBlockTag(child.nodeName) && child.nodeName !== 'BR' && child.nodeName !== 'VIDEO' && child.nodeName !== 'AUDIO' && child.nodeName !== 'IFRAME' && child.nodeName !== 'SCRIPT');
      if (inline) {
        if (!run) { run = make('p'); ed.insertBefore(run, child); }
        run.appendChild(child);
      } else if (child.nodeName === 'BR' || child.nodeName === 'VIDEO' || child.nodeName === 'AUDIO' || child.nodeName === 'IFRAME') {
        if (!run) { run = make('p'); ed.insertBefore(run, child); }
        run.appendChild(child);
      } else {
        run = null;
      }
      child = next;
    }
    if (!ed.firstChild) ed.appendChild(make('p', null, [make('br')]));
  };

  // Used by commands that need leaf-level blocks.
  AuroraDocs.prototype._wrapLoose = function () { this._normaliseRoot(); };

  /**
   * The caption that belongs to one picture: the one right after the picture (or after the link or
   * wrapper around it), or a lone leading caption in front of it. A caption is never matched by
   * position in the figure alone, so a shared figure keeps every picture's own caption.
   */
  AuroraDocs.prototype._figureCaptionOf = function (figure, img) {
    if (!figure || !img) return null;
    var holder = img;
    while (holder.parentNode && holder.parentNode !== figure) holder = holder.parentNode;
    if (holder.parentNode === figure) {
      var after = holder.nextElementSibling;
      if (after && after.nodeName === 'FIGCAPTION') return after;
    }
    var first = figure.firstElementChild;
    if (first && first.nodeName === 'FIGCAPTION') {
      var next = first.nextElementSibling;
      if (next && (next === img || (next.contains && next.contains(img)))) return first;
    }
    return null;
  };

  /**
   * Cleans up after a deleted picture. A figure left holding nothing but captions and empty
   * markup was that picture's frame, so it goes whole. When other images remain, each caption
   * is kept only beside its own image, so deleting one picture of several takes its caption too.
   * A figure whose text is still there (a quoted passage, for example) is never removed.
   */
  AuroraDocs.prototype._sweepFigures = function () {
    var editable = this.editable;
    if (!editable || this.mode === 'code') return;
    var self = this;
    editable.querySelectorAll('figure').forEach(function (figure) {
      var imgs = figure.querySelectorAll('img');
      if (!imgs.length) {
        // The caption is the picture's, so it goes too. Empty wrappers (a <p><br></p> left by
        // the browser) are part of the frame, but text or another block is content worth keeping.
        var rest = figure.cloneNode(true);
        rest.querySelectorAll('figcaption').forEach(function (cap) { cap.remove(); });
        var content = rest.textContent.trim() ||
          rest.querySelector('video,audio,iframe,table,hr,pre,code,ul,ol,h1,h2,h3,h4,h5,h6,blockquote');
        if (!content) figure.remove();
        return;
      }
      // Keep the caption that belongs to each remaining picture. A caption that belongs to no
      // picture in the figure (for example the one that belonged to the removed image) goes.
      var keep = [];
      Array.prototype.forEach.call(imgs, function (img) {
        var own = self._figureCaptionOf(figure, img);
        if (own && keep.indexOf(own) < 0) keep.push(own);
      });
      figure.querySelectorAll('figcaption').forEach(function (cap) {
        if (keep.indexOf(cap) < 0) cap.remove();
      });
    });
    this._imgCount = editable.querySelectorAll('img').length;
  };

  /** The figure that holds this picture, creating one around it when asked. Never rewrites it. */
  AuroraDocs.prototype._imageFigure = function (img, create) {
    // A responsive <picture> is the block that moves; wrapping its <img> would put a figure
    // inside the picture, where its sources no longer apply.
    var node = img.closest && img.closest('picture') ? img.closest('picture') : img;
    var fig = node.closest ? node.closest('figure') : null;
    if (fig || !create) return fig;
    fig = make('figure');
    var parent = node.parentNode;
    if (!parent) return fig.appendChild(node), fig;
    // A figure is a block and cannot live inside a paragraph or a heading. When the picture sits
    // in one (directly or through an inline wrapper), the figure goes after that top-level block
    // and the picture moves into it, so the live DOM and the saved HTML are both valid.
    var top = parent;
    while (top.parentNode && top.parentNode !== this.editable) top = top.parentNode;
    var inParagraph = /^(P|H[1-6])$/.test(parent.nodeName) || /^(P|H[1-6])$/.test(top.nodeName);
    if (inParagraph && top.parentNode === this.editable) {
      top.parentNode.insertBefore(fig, top.nextSibling);
      fig.appendChild(node);
      if (!top.textContent.trim() && !top.querySelector('img,video,audio,iframe,table,hr,pre')) top.remove();
      return fig;
    }
    parent.insertBefore(fig, node);
    fig.appendChild(node);
    return fig;
  };

  /**
   * Applies the image dialog's figure choice to one picture. Other pictures and captions in a
   * shared figure are left exactly as they are; only this picture's own caption is added, changed
   * or removed. Unwrapping moves just this picture out of the figure.
   */
  AuroraDocs.prototype._updateImageFigure = function (img, wrap, captionText) {
    var node = img.closest && img.closest('picture') ? img.closest('picture') : img;
    var fig = node.closest ? node.closest('figure') : null;
    var cap = fig ? this._figureCaptionOf(fig, img) : null;
    if (wrap) {
      fig = fig || this._imageFigure(img, true);
      cap = this._figureCaptionOf(fig, img);
      if (captionText) {
        if (cap) {
          if (cap.textContent !== captionText) cap.textContent = captionText;
        } else {
          cap = make('figcaption', null, [document.createTextNode(captionText)]);
          var holder = node;
          while (holder.parentNode && holder.parentNode !== fig) holder = holder.parentNode;
          if (holder.nextSibling) fig.insertBefore(cap, holder.nextSibling); else fig.appendChild(cap);
        }
      } else if (cap) {
        cap.remove();
      }
    } else if (fig) {
      if (cap) cap.remove();
      fig.parentNode.insertBefore(node, fig);
      this._sweepFigures();
    }
    this._imgCount = this.editable.querySelectorAll('img').length;
  };

  /** Puts the caret where a removed picture was, so typing continues in place. */
  AuroraDocs.prototype._caretAtRemoval = function (host, next) {
    if (!host || !this.editable.contains(host)) return;
    var target = host, before = next;
    if (host === this.editable) {
      // A caret at the root would make loose text: give it an empty paragraph.
      var p = make('p', null, [make('br')]);
      if (next && next.parentNode === host) host.insertBefore(p, next); else host.appendChild(p);
      target = p; before = null;
    }
    if (!target) return;
    var r = document.createRange();
    if (before && before.parentNode === target) r.setStartBefore(before); else r.selectNodeContents(target);
    r.collapse(true);
    var sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(r);
    this._savedRange = r.cloneRange();
    if (this.focus) this.focus();
  };

  /** Removes one picture, its now-empty frame and its caption, then restores the caret. */
  AuroraDocs.prototype._removeImage = function (img) {
    if (!img || img.nodeName !== 'IMG' || !this.editable.contains(img)) return false;
    var fig = img.closest ? img.closest('figure') : null;
    var host = fig ? fig.parentNode : img.parentNode;
    var next = fig ? fig.nextSibling : img.nextSibling;
    this._pushHistory();
    img.parentNode.removeChild(img);
    this._sweepFigures();
    this._caretAtRemoval(host, next);
    this.afterEdit();
    return true;
  };

  /* ---------- typed-link autolink and clipboard profile ---------- */

  /** The link types this document can carry, including a host's per-profile override. */
  AuroraDocs.prototype.linkTypes = function () {
    return linkTypesFor(this.markup, this.options.markupLinkTypes);
  };

  /** Makes a typed anchor, or null when the profile does not allow that link type. */
  AuroraDocs.prototype._typedAnchor = function (found) {
    if (!found || this.linkTypes().indexOf(found.type) < 0) return null;
    var a = make('a');
    a.setAttribute('href', found.href);
    a.textContent = found.text;
    return a;
  };

  /**
   * Converts the word just before the caret into a typed link when Space or Enter ends it. Runs
   * only in the visible editor, outside an existing link or code, and only when `autolink` is on.
   * Returns true when the caret is now after a new anchor.
   */
  AuroraDocs.prototype._autolinkBeforeCaret = function () {
    if (this.options.autolink === false || this.markup === 'plain' || this._readOnly || this._locked) return false;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    var range = sel.getRangeAt(0);
    if (!range.collapsed || range.startContainer.nodeType !== 3) return false;
    var node = range.startContainer;
    var parent = node.parentNode;
    while (parent && parent !== this.editable) {
      if (/^(A|CODE|PRE)$/.test(parent.nodeName)) return false;
      parent = parent.parentNode;
    }
    var before = node.nodeValue.slice(0, range.startOffset);
    var match = /([^\s]+)$/.exec(before);
    if (!match) return false;
    // Only a value that is the whole block becomes a link. A URL inside a sentence is left alone;
    // otherwise ordinary prose such as "length.Typing" is mistaken for a host name as it is typed.
    if (before.slice(0, before.length - match[1].length).trim()) return false;
    var found = detectLink(match[1]);
    var anchor = this._typedAnchor(found);
    if (!anchor) return false;
    // While a typing run is waiting for the idle debounce, the debounce records the whole run,
    // so autolink adds no separate undo step. A programmatic call outside typing needs its own
    // snapshot, so undo can return to the plain word.
    if (!this._dirtyTimer) this._pushHistory();
    var r = document.createRange();
    r.setStart(node, before.length - match[1].length);
    r.setEnd(node, range.startOffset);
    r.deleteContents();
    r.insertNode(anchor);
    var after = document.createRange();
    after.setStartAfter(anchor);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    this._savedRange = after.cloneRange();
    return true;
  };

  var QUOTE_STYLES = {
    en: { dOpen: '\u201C', dClose: '\u201D', sOpen: '\u2018', sClose: '\u2019' },
    de: { dOpen: '\u201E', dClose: '\u201C', sOpen: '\u201A', sClose: '\u2018' },
    // Narrow no-break spaces: Chromium turns a typed U+00A0 next to a letter into a plain space.
    fr: { dOpen: '\u00AB\u202F', dClose: '\u202F\u00BB', sOpen: '\u2039\u202F', sClose: '\u202F\u203A' }
  };
  var SMART_WORD;
  try { SMART_WORD = new RegExp('[\\p{L}\\p{N}\\p{M}_]', 'u'); }
  catch (e) { SMART_WORD = /[A-Za-z0-9_\u00C0-\u024F]/; }

  /** Applies opt-in smart typography to the character just typed outside code and preformatted text. */
  AuroraDocs.prototype._applySmartTypography = function (char) {
    if (this.mode !== 'wysiwyg' || this._readOnly || this._locked) return false;
    var cfg = this.options.smartTypography;
    if (!cfg) return false;
    var flags = cfg === true ? { quotes: true, dashes: true, ellipsis: true }
      : { quotes: cfg.quotes !== false, dashes: cfg.dashes !== false, ellipsis: cfg.ellipsis !== false };
    var base = AuroraDocs.contentLocale(this).split('-')[0];
    var qs = QUOTE_STYLES[base] || QUOTE_STYLES.en;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    var range = sel.getRangeAt(0);
    if (!range.collapsed || range.startContainer.nodeType !== 3) return false;
    var node = range.startContainer, offset = range.startOffset;
    if (!this.editable.contains(node)) return false;
    var parent = node.parentNode;
    while (parent && parent !== this.editable) {
      if (/^(PRE|CODE)$/.test(parent.nodeName)) return false;
      parent = parent.parentNode;
    }
    var text = node.nodeValue || '';
    if (offset < 1 || text.charAt(offset - 1) !== char) return false;
    var start = offset - 1, replacement = '';
    if (char === '"' && flags.quotes) {
      var prev = offset >= 2 ? text.charAt(offset - 2) : '';
      var opening = !prev || /[\s([{<\u2013\u2014\-/\u00AB\u00BB\u2039\u203A\u201E\u201A]/.test(prev);
      replacement = opening ? qs.dOpen : qs.dClose;
    } else if (char === "'" && flags.quotes) {
      var before = offset >= 2 ? text.charAt(offset - 2) : '';
      var next = text.charAt(offset);
      if (before && next && SMART_WORD.test(before) && SMART_WORD.test(next)) replacement = '\u2019';
      else if (!before || /[\s([{<\u2013\u2014\-/\u00AB\u00BB\u2039\u203A\u201E\u201A]/.test(before)) replacement = qs.sOpen;
      else replacement = qs.sClose;
    } else if (char === '-' && flags.dashes) {
      if (offset >= 2 && text.charAt(offset - 2) === '\u2013') { start = offset - 2; replacement = '\u2014'; }
      else if (offset >= 2 && text.charAt(offset - 2) === '-') { start = offset - 2; replacement = '\u2013'; }
    } else if (char === '.' && flags.ellipsis) {
      if (offset >= 3 && text.slice(offset - 3, offset) === '...') { start = offset - 3; replacement = '\u2026'; }
    }
    if (!replacement) return false;
    // The idle input debounce records the typing run, so typography adds no separate undo step.
    node.nodeValue = text.slice(0, start) + replacement + text.slice(offset);
    var after = document.createRange();
    after.setStart(node, start + replacement.length);
    after.collapse(true);
    this._setSelectionRange(after);
    return true;
  };

  /**
   * Copies the selection with the source profile attached. A paste from another profile is then
   * a known conversion rather than an unexplained loss: it is announced (and converted by the
   * target's own insertHTML path) instead of silently changing the document's contract.
   */
  AuroraDocs.prototype._onCopy = function (e) {
    if (!this.editable || !e.clipboardData) return;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    var range = sel.getRangeAt(0);
    if (range.collapsed || !this.editable.contains(range.commonAncestorContainer)) return;
    var holder = make('div');
    holder.setAttribute('data-aurora-markup', this.markup);
    holder.appendChild(range.cloneContents());
    e.clipboardData.setData('text/html', holder.outerHTML);
    e.clipboardData.setData('text/plain', sel.toString());
    e.preventDefault();
  };

  /** Reads the profile wrapper a copy wrote, returning { html, markup } with the wrapper removed. */
  function clipboardMarkup(html) {
    if (!html) return { html: html, markup: null };
    var tpl = make('template');
    AuroraDocs.setHTML(tpl, html);
    var first = tpl.content.firstElementChild;
    if (!first || !first.hasAttribute || !first.hasAttribute('data-aurora-markup')) return { html: html, markup: null };
    var markup = normalizeMarkup(first.getAttribute('data-aurora-markup'));
    var out = '';
    Array.prototype.forEach.call(first.childNodes, function (n) { out += n.nodeType === 1 ? n.outerHTML : (n.nodeValue || ''); });
    return { html: out, markup: markup };
  }

  /* ---------- plugin-facing helpers for paste and drop ---------- */

  AuroraDocs.prototype._onPaste = function (e) {
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) return;
    if (this._locked) { e.preventDefault(); return; }   // a locked editor takes no paste
    // A screenshot or an image copied from the file system arrives as a file, not as markup.
    var files = cd.files && cd.files.length ? Array.prototype.slice.call(cd.files) : [];
    if (!files.length && cd.items) {
      Array.prototype.forEach.call(cd.items, function (item) {
        if (item.kind !== 'file') return;
        var f = item.getAsFile && item.getAsFile();
        if (f) files.push(f);
      });
    }
    var images = files.filter(function (f) { return /^image\//.test(f.type); });
    if (images.length) {
      e.preventDefault();
      this._insertImageFiles(images);
      return;
    }
    var html = cd.getData('text/html');
    var text = cd.getData('text/plain');
    // A plain-text document takes no markup, and no pasted picture either.
    if (this.markup === 'plain') {
      html = '';
      if (images.length) { e.preventDefault(); return; }
    }
    var plain = !!this._pastePlain;
    this._pastePlain = false;
    var source = clipboardMarkup(plain ? '' : html);
    if (source.markup && source.markup !== this.markup) {
      // Name what the conversion costs as well as the two profiles. The status slot is an
      // aria-live output, so the same report is announced to a screen reader.
      var clipboardChange = this._lossesIn(source.html, this.markup);
      if (clipboardChange) {
        clipboardChange.from = source.markup;
        clipboardChange.to = this.markup;
      }
      this.emit('markupclipboard', { from: source.markup, to: this.markup, change: clipboardChange });
      this.notify(this.t('markupClipboard', { from: source.markup, to: this.markup }), 'info', 3500);
    }
    html = source.html;
    var ctx = { html: html, text: text, event: e, handled: false, plain: plain };
    for (var i = 0; i < this._pasteHandlers.length; i++) {
      var r = this._pasteHandlers[i].call(this, ctx, this);
      if (r === true || ctx.handled) { e.preventDefault(); return; }
    }
    e.preventDefault();
    if (ctx.html) {
      // A paste is a user conversion, not a host API call: the profile's own paste handling is
      // the report, so this does not add a second warning on every rich paste.
      this.insertHTML(ctx.html, { quiet: true });
    } else if (text) {
      var single = /\r\n?|\n/.test(text.trim()) ? null : detectLink(text.trim());
      var anchor = this.options.autolink === false ? null : this._typedAnchor(single);
      if (anchor) { this.insertNode(anchor); return; }
      var lines = text.replace(/\r\n?/g, '\n').split('\n');
      var frag = document.createDocumentFragment();
      lines.forEach(function (line, idx) {
        if (idx) frag.appendChild(make('br'));
        frag.appendChild(document.createTextNode(line));
      });
      this.insertNode(frag);
    }
  };

  // A dropped picture becomes a data: URL inside the document. Past a few megabytes that makes
  // every save and change payload huge, so such files are sent to the file manager instead.
  var MAX_EMBED_BYTES = 4 * 1024 * 1024;

  /** Inserts image files at the caret; past a few megabytes they go to the file manager instead. */
  AuroraDocs.prototype._insertImageFiles = function (files) {
    if (this.markup === 'plain') return;      // a plain-text document holds no pictures
    var self = this;
    Array.prototype.forEach.call(files, function (file) {
      if (!/^image\//.test(file.type)) return;
      if (file.size > MAX_EMBED_BYTES) {
        self.notify(self.t('imageTooLarge'), 'error');
        var fm = self.options.fileManager;
        if (fm && fm.url && typeof self.openFileManager === 'function') {
          self.openFileManager({ mode: 'image', onPick: function (url) {
            if (url) { self._restoreRange(); self.insertNode(make('img', { src: url, alt: file.name })); }
          } });
        }
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var img = make('img', { src: reader.result, alt: file.name });
        self.insertNode(img);
      };
      reader.readAsDataURL(file);
    });
  };

  AuroraDocs.prototype._onDrop = function (e) {
    var files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) {
      // A dragged selection carries HTML, not a file. Inserting it natively would skip the
      // sanitiser and the markup profile, so take it through insertHTML() at the drop point.
      var types = e.dataTransfer && e.dataTransfer.types;
      if (!types || Array.prototype.indexOf.call(types, 'text/html') < 0) return;
      if (this._locked) { e.preventDefault(); return; }
      e.preventDefault();
      var dropped = e.dataTransfer.getData('text/html');
      if (!dropped) return;
      var range = null;
      if (typeof document.caretRangeFromPoint === 'function') {
        range = document.caretRangeFromPoint(e.clientX, e.clientY);
      } else if (typeof document.caretPositionFromPoint === 'function') {
        var pos = document.caretPositionFromPoint(e.clientX, e.clientY);
        if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); range.collapse(true); }
      }
      if (range && this.editable.contains(range.startContainer)) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        this._savedRange = range.cloneRange();
      }
      this.insertHTML(dropped);
      return;
    }
    if (this._locked) { e.preventDefault(); return; }   // a locked editor takes no drops
    if (this.markup === 'plain') { e.preventDefault(); return; }   // nor does a text-only document
    e.preventDefault();
    this._insertImageFiles(files);
  };

  /* ---------- plugin loading helpers ---------- */

  var manifestCache = Object.create(null);
  var registryCache = Object.create(null);
  var scriptLoads = Object.create(null);

  function fetchJSON(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('AuroraDocs.loadPlugins: ' + url + ' answered HTTP ' + r.status);
      return r.json();
    });
  }

  /** SHA-256 is stored as hex in the registry; Subresource Integrity wants base64. */
  function hexToBase64(hex) {
    var bytes = '';
    for (var i = 0; i < hex.length; i += 2) bytes += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    return btoa(bytes);
  }

  /**
   * Fetches plugins/registry.json once per base. `verify: 'off'` skips it; the default (`'auto'`)
   * warns and continues when it is missing, and `'strict'` refuses to load an unpinned script.
   */
  function registryFor(base, o) {
    if (o.verify === 'off' || o.verify === false) return Promise.resolve(null);
    var url = o.registry || (base + 'registry.json');
    if (!registryCache[url]) {
      registryCache[url] = fetchJSON(url).catch(function (err) {
        if (o.verify === 'strict') {
          throw new Error('AuroraDocs.loadPlugins: no integrity registry at ' + url + ' (' + err.message + ')');
        }
        console.warn('AuroraDocs.loadPlugins: could not read ' + url + ' (' + err.message + '); loading plugins without an integrity pin');
        return null;
      });
    }
    return registryCache[url];
  }

  /** The SRI value for a registry entry, or null when the file is not pinned. */
  function integrityFor(registry, name, strict) {
    if (!registry) return null;
    var entry = (registry.entries || []).filter(function (e) { return e.name === name; })[0];
    if (!entry || !entry.source || !entry.source.sha256) {
      if (strict) throw new Error('AuroraDocs.loadPlugins: "' + name + '" is not in the integrity registry');
      return null;
    }
    return 'sha256-' + hexToBase64(entry.source.sha256);
  }

  /** Loads one plugin script once, pinning it to the registry hash when one is available. */
  function loadPluginScript(url, integrity) {
    var key = url + '|' + (integrity || '');
    if (scriptLoads[key]) return scriptLoads[key];
    scriptLoads[key] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url;
      s.async = false;
      if (integrity) s.integrity = integrity;
      s.onload = function () { resolve(url); };
      s.onerror = function () {
        reject(new Error('AuroraDocs.loadPlugins: could not load ' + url +
          (integrity ? ' (integrity check failed; expected ' + integrity + ')' : '')));
      };
      document.head.appendChild(s);
    });
    return scriptLoads[key];
  }

  /**
   * Loads plugin scripts by name and resolves when they are registered. File names and
   * dependencies come from plugins/manifest.json, so the page needs no hand-written
   * <script> order. The page must be served over HTTP (the manifest is fetched).
   *
   *   await AuroraDocs.loadPlugins(['search', 'markdown']);
   *   await AuroraDocs.loadPlugins(['toc'], { base: '/vendor/aurora/plugins/' });
   *   await AuroraDocs.loadPlugins(['search'], { verify: 'strict' });
   *
   * Every script is pinned to the SHA-256 in plugins/registry.json (Subresource Integrity), so a
   * swapped file is refused by the browser instead of being run. `verify: 'off'` skips the registry;
   * `'strict'` fails when a plugin is not pinned; the default `'auto'` warns and continues.
   */
  AuroraDocs.loadPlugins = function (names, opts) {
    var o = opts || {};
    var base = o.base || 'plugins/';
    if (base.charAt(base.length - 1) !== '/') base += '/';
    var wanted = (typeof names === 'string' ? [names] : (names || [])).slice();
    if (!wanted.length) return Promise.resolve([]);
    var manifestUrl = o.manifest || (base + 'manifest.json');
    var manifest = manifestCache[manifestUrl] || (manifestCache[manifestUrl] = fetchJSON(manifestUrl));
    return Promise.all([manifest, registryFor(base, o)]).then(function (both) {
      var m = both[0], registry = both[1];
      var aliases = Object.assign({}, LEGACY_PLUGIN_NAMES, m.aliases || {});
      // Resolve old names before anything else, so `requires`, `pluginOptions` and the returned
      // list all use the modern name.
      wanted = wanted.map(function (name) {
        var resolved = aliases[name] || name;
        if (resolved !== name) console.warn('AuroraDocs.loadPlugins: "' + name + '" was renamed to "' + resolved + '"');
        return resolved;
      }).filter(function (name, i, list) { return list.indexOf(name) === i; });
      var entries = (m.modules || []).concat(m.plugins || []);
      var byName = Object.create(null);
      entries.forEach(function (e) { byName[e.name] = e; });
      // The requested plugins plus their dependencies, in manifest order (dependencies first).
      var needs = Object.create(null);
      function want(name) {
        if (needs[name]) return;
        var entry = byName[name];
        if (!entry) throw new Error('AuroraDocs.loadPlugins: unknown plugin "' + name + '" in ' + manifestUrl);
        needs[name] = true;
        (entry.requires || []).forEach(want);
      }
      wanted.forEach(want);
      return entries
        .filter(function (e) { return needs[e.name]; })
        .reduce(function (chain, entry) {
          return chain.then(function () {
            if (pluginRegistry[entry.name]) return null;
            var integrity = integrityFor(registry, entry.name, o.verify === 'strict');
            return loadPluginScript(base + entry.file, integrity);
          });
        }, Promise.resolve())
        .then(function () { return wanted; });
    });
  };

  /**
   * Loads plugin scripts after the editor is running, then initialises them on this editor.
   * Use it for features that are not needed on first paint; the promise resolves with the names.
   *
   *   await editor.loadPlugins(['wordcount', 'outline']);
   */
  AuroraDocs.prototype.loadPlugins = function (names, opts) {
    var self = this;
    var wanted = typeof names === 'string' ? [names] : (names || []).slice();
    return AuroraDocs.loadPlugins(wanted, opts).then(function (loaded) {
      // Loading a plugin the editor already has is a no-op: it must not run init() twice, which
      // would register its commands and listeners a second time.
      var fresh = loaded.filter(function (name) { return !self.plugins[name]; });
      loaded.forEach(function (name) {
        if (self.options.plugins.indexOf(name) < 0) self.options.plugins.push(name);
      });
      if (!fresh.length) return [];
      self._initPlugins();
      self._renderToolbar();
      self.emit('pluginsloaded', { names: fresh });
      return fresh;
    });
  };

  /**
   * Removes one plugin from this editor: its destroy() runs, the commands it added are deleted and
   * its per-instance API is dropped. The script stays registered, so loadPlugins() can add it back.
   */
  AuroraDocs.prototype.unloadPlugin = function (name) {
    var plugin = this.plugins[name];
    if (!plugin) return false;
    if (typeof plugin.destroy === 'function') plugin.destroy.call(this);
    var self = this;
    (this._pluginCommands[name] || []).forEach(function (command) { self.commands.delete(command); });
    delete this._pluginCommands[name];
    delete this.plugins[name];
    delete this._pluginApi[name];
    this.options.plugins = this.options.plugins.filter(function (entry) {
      var entryName = typeof entry === 'string' ? entry : entry && entry.name;
      // A page may have listed a plugin under its pre-1.0 name.
      return (LEGACY_PLUGIN_NAMES[entryName] || entryName) !== name;
    });
    if (this._ready) this._renderToolbar();
    this.emit('pluginunloaded', { name: name });
    return true;
  };

  /** Unloads several plugins; returns the names that were actually removed. */
  AuroraDocs.prototype.unloadPlugins = function (names) {
    var self = this;
    var removed = [];
    (typeof names === 'string' ? [names] : (names || [])).forEach(function (name) {
      if (self.unloadPlugin(name)) removed.push(name);
    });
    return removed;
  };

  /** Returns the plugin's per-instance API object (what its init() returned), or null. */
  AuroraDocs.prototype.getPlugin = function (name) {
    name = LEGACY_PLUGIN_NAMES[name] || name;
    if (!this.plugins[name]) return null;
    return this._pluginApi[name] || {};
  };

  AuroraDocs.prototype.getVersion = function () { return VERSION; };

  /* ---------- key normalisation (shared by keyboard code) ---------- */

  var IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

  function normaliseCombo(combo) {
    var parts = String(combo).split('+').map(function (p) { return p.trim(); });
    var key = parts.pop().toLowerCase();
    var mods = { mod: false, shift: false, alt: false };
    parts.forEach(function (p) {
      var m = p.toLowerCase();
      if (m === 'mod' || m === 'ctrl' || m === 'cmd' || m === 'meta' || m === 'control') mods.mod = true;
      else if (m === 'shift') mods.shift = true;
      else if (m === 'alt' || m === 'option') mods.alt = true;
    });
    if (key === 'space') key = ' ';
    return (mods.mod ? 'mod+' : '') + (mods.alt ? 'alt+' : '') + (mods.shift ? 'shift+' : '') + key;
  }

  function eventCombo(e) {
    var key = e.key;
    if (!key || key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') return null;
    var mods = (e.ctrlKey || e.metaKey ? 'mod+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '');
    return mods + key.toLowerCase();
  }

  AuroraDocs.normaliseCombo = normaliseCombo;
  AuroraDocs.eventCombo = eventCombo;
  AuroraDocs.isMac = IS_MAC;
  AuroraDocs.DEFAULT_STRINGS = DEFAULT_STRINGS;

  /* ---------- Trusted Types ---------- */

  // Every HTML write in the editor goes through setHTML(). A page with
  // require-trusted-types-for 'script' needs the policy created here; it does not sanitise, so
  // sanitize() still runs first wherever content is untrusted.
  var htmlPolicy;                     // undefined until the first write; null when unavailable
  AuroraDocs.trustedTypes = true;     // set false before creating an editor to skip the policy

  /** The content language tag for locale-aware text tools: editor option, then page lang. */
  AuroraDocs.contentLocale = function (ed) {
    var raw = (ed && ed.options && ed.options.lang)
      || (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || 'en';
    return String(raw).toLowerCase().replace(/_/g, '-');
  };

  function writePolicy() {
    if (htmlPolicy === undefined) {
      var tt = global.trustedTypes;
      try {
        htmlPolicy = tt ? tt.createPolicy('auroradocs', {
          createHTML: String,
          createScriptURL: String
        }) : null;
      } catch (e) {
        // The name exists already (a host policy, or a second copy of the bundle): reuse it.
        htmlPolicy = (tt && tt.getPolicy && tt.getPolicy('auroradocs')) || null;
      }
    }
    return htmlPolicy;
  }

  /** A TrustedHTML value under Trusted Types, or the same string when the API is absent. */
  AuroraDocs.html = function (value) {
    var s = value == null ? '' : String(value);
    if (!AuroraDocs.trustedTypes) return s;
    var policy = writePolicy();
    return policy ? policy.createHTML(s) : s;
  };

  /** A TrustedScriptURL value under Trusted Types, for lazy plugin chunks. */
  AuroraDocs.scriptURL = function (value) {
    var s = value == null ? '' : String(value);
    if (!AuroraDocs.trustedTypes) return s;
    var policy = writePolicy();
    return policy && typeof policy.createScriptURL === 'function' ? policy.createScriptURL(s) : s;
  };

  /** The editor's only HTML sink. */
  AuroraDocs.setHTML = function (el, value) { el.innerHTML = AuroraDocs.html(value); };

  /* ---------- network helpers ---------- */

  // A request URL must be relative or http(s). Data, blob, file and script schemes are never
  // fetched by the shared helper; callers that accept an embedded data: image decode it first.
  // When the sanitiser defines AuroraDocs.isSafeUrl (the one shared URL policy), it is consulted
  // as well, so a URL the sanitiser rejects cannot reach a plugin request.
  function safeRequestUrl(value, opts) {
    var o = opts || {};
    var text = String(value == null ? '' : value).trim();
    if (!text || /[\u0000-\u001F\u007F]/.test(text)) return false;
    var compact = text.replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!compact) return false;
    if (typeof AuroraDocs.isSafeUrl === 'function'
        && !AuroraDocs.isSafeUrl(text, { allowData: !!o.allowData })) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) {
      return /^https?:/i.test(compact) || (!!o.allowData && /^data:/i.test(compact));
    }
    return true;
  }

  function responseMime(response) {
    var headers = response && response.headers;
    if (!headers || typeof headers.get !== 'function') return '';
    return String(headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  }

  function cancelResponseBody(response) {
    try {
      if (response && response.body && typeof response.body.cancel === 'function') {
        var job = response.body.cancel();
        if (job && typeof job.catch === 'function') job.catch(function () {});
      }
    } catch (e) { /* a locked or already-read body cannot be cancelled */ }
  }

  function utf8Encode(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
      else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < text.length) {
        var c2 = text.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
      } else {
        out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
      }
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    var decoder = typeof TextDecoder !== 'undefined' ? TextDecoder
      : (typeof global.TextDecoder === 'function' ? global.TextDecoder : null);
    if (decoder) {
      try { return new decoder('utf-8').decode(bytes); } catch (e) { /* use the reader below */ }
    }
    var out = '';
    for (var i = 0; i < bytes.length;) {
      var b = bytes[i++];
      if (b < 0x80) out += String.fromCharCode(b);
      else if (b >= 0xC0 && b < 0xE0 && i < bytes.length) {
        out += String.fromCharCode(((b & 0x1F) << 6) | (bytes[i++] & 0x3F));
      } else if (b >= 0xE0 && b < 0xF0 && i + 1 < bytes.length) {
        var c1 = bytes[i++], c2 = bytes[i++];
        out += String.fromCharCode(((b & 0x0F) << 12) | ((c1 & 0x3F) << 6) | (c2 & 0x3F));
      } else if (b >= 0xF0 && i + 2 < bytes.length) {
        var d1 = bytes[i++], d2 = bytes[i++], d3 = bytes[i++];
        var cp = (((b & 0x07) << 18) | ((d1 & 0x3F) << 12) | ((d2 & 0x3F) << 6) | (d3 & 0x3F)) - 0x10000;
        out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
      } else {
        out += String.fromCharCode(0xFFFD);
      }
    }
    return out;
  }

  function joinChunks(chunks, total) {
    if (chunks.length === 1) return chunks[0];
    var out = new Uint8Array(total);
    var at = 0;
    for (var i = 0; i < chunks.length; i++) {
      out.set(chunks[i], at);
      at += chunks[i].length;
    }
    return out;
  }

  /**
   * Reads a response body with a byte ceiling. Streams are read chunk by chunk, so a false or
   * missing Content-Length cannot make the page buffer a huge reply: the reader is cancelled as
   * soon as the next chunk would pass `maxBytes` and the promise resolves to null. A response
   * without a browser stream falls back to arrayBuffer() with the same final size check.
   */
  function readCapped(response, maxBytes) {
    var max = maxBytes > 0 ? maxBytes : 0;
    if (!response) return Promise.reject(new Error('no response'));
    if (response.body && typeof response.body.getReader === 'function') {
      var reader = response.body.getReader();
      var chunks = [];
      var total = 0;
      function cancel() {
        try {
          var job = reader.cancel();
          return job && typeof job.then === 'function' ? job.catch(function () {}) : Promise.resolve();
        } catch (e) { return Promise.resolve(); }
      }
      return new Promise(function (resolve, reject) {
        function step() {
          reader.read().then(function (part) {
            if (part && part.done) { resolve(joinChunks(chunks, total)); return; }
            var raw = part ? part.value : null;
            if (!raw) { step(); return; }
            var chunk = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
            if (!chunk.length) { step(); return; }
            if (max > 0 && total + chunk.length > max) {
              cancel().then(function () { resolve(null); });
              return;
            }
            chunks.push(chunk);
            total += chunk.length;
            step();
          }, function (err) {
            cancel().then(function () { reject(err); });
          });
        }
        step();
      });
    }
    if (typeof response.arrayBuffer === 'function') {
      return response.arrayBuffer().then(function (buffer) {
        var bytes = new Uint8Array(buffer);
        if (max > 0 && bytes.length > max) return null;
        return bytes;
      });
    }
    return Promise.reject(new Error('response has no readable body'));
  }

  /**
   * The one network request helper plugins use. It validates the URL (relative or http(s)), sends
   * no cookies unless `credentials` asks for them ('same-origin' or 'include'), checks the
   * response type when `types` is given, and throws 'HTTP <status>' on a non-2xx reply unless
   * `ok: false` asks for the raw response. Recognised options: the fetch init fields, plus `types`,
   * `ok` and `maxBytes` (used by readResponse()).
   */
  AuroraDocs.request = function (url, opts) {
    var o = opts || {};
    if (!safeRequestUrl(url, o)) return Promise.reject(new Error('unsafe URL'));
    if (typeof global.fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'));
    var init = { credentials: o.credentials || 'omit' };
    ['method', 'headers', 'body', 'mode', 'redirect', 'cache', 'referrerPolicy', 'integrity', 'keepalive', 'signal']
      .forEach(function (key) { if (o[key] !== undefined) init[key] = o[key]; });
    return global.fetch(url, init).then(function (response) {
      if (!response) throw new Error('no response');
      if (o.ok !== false && !response.ok) {
        cancelResponseBody(response);
        throw new Error('HTTP ' + response.status);
      }
      if (o.types) {
        var mime = responseMime(response);
        var ok = false;
        try { o.types.lastIndex = 0; ok = o.types.test(mime); } catch (e) { ok = false; }
        if (!ok) {
          cancelResponseBody(response);
          throw new Error('unsupported response type');
        }
      }
      return response;
    });
  };

  /**
   * Reads a response as 'bytes' (default), 'text' or 'json', with a streaming byte ceiling.
   * Rejects with 'response too large' when the body is over `maxBytes`; an HTTP error must be
   * handled before this call (request() throws by default). Mocks without a stream fall back to
   * json()/text().
   */
  AuroraDocs.readResponse = function (response, opts) {
    var o = opts || {};
    var as = o.as || 'bytes';
    var max = o.maxBytes === undefined ? 0 : Number(o.maxBytes);
    if (!(max > 0)) max = 0;
    if (!response) return Promise.reject(new Error('no response'));
    var stream = !!(response.body && typeof response.body.getReader === 'function');
    if (as === 'json' && !stream && typeof response.arrayBuffer !== 'function'
        && typeof response.json === 'function') {
      return response.json();
    }
    if (as === 'text' && !stream && typeof response.arrayBuffer !== 'function'
        && typeof response.text === 'function') {
      return response.text().then(function (text) {
        if (max > 0 && utf8Encode(text).length > max) throw new Error('response too large');
        return text;
      });
    }
    return readCapped(response, max).then(function (bytes) {
      if (bytes === null) throw new Error('response too large');
      if (as === 'bytes') return bytes;
      var text = utf8Decode(bytes);
      if (as === 'text') return text;
      if (as === 'json') return JSON.parse(text);
      throw new Error('unknown response mode');
    });
  };

  /**
   * One text read with the shared request rules. Rejects with 'response too large' when the
   * response is over `maxBytes`; a bad URL, HTTP error or missing allowed type also rejects.
   */
  AuroraDocs.fetchText = function (url, opts) {
    var o = opts || {};
    return AuroraDocs.request(url, o).then(function (response) {
      return AuroraDocs.readResponse(response, { as: 'text', maxBytes: o.maxBytes });
    });
  };

  /**
   * One JSON read with the shared request rules: a reply that is not ok rejects with 'HTTP ' +
   * status, and a bad, malformed or over-cap reply rejects. Plugins that read a JSON file share
   * this read. Existing callers pass RequestInit options; `types` and `maxBytes` are optional.
   */
  /** Shared MIME matchers for plugin JSON and HTML reads. */
  AuroraDocs.JSON_TYPES = /^(?:application|text)\/(?:[\w.+-]+\+)?json$/i;
  AuroraDocs.HTML_TYPES = /^(?:text\/(?:html|plain)|application\/xhtml\+xml)$/i;

  AuroraDocs.fetchJson = function (url, opts) {
    var o = opts || {};
    return AuroraDocs.request(url, o).then(function (response) {
      return AuroraDocs.readResponse(response, { as: 'json', maxBytes: o.maxBytes });
    });
  };

  /**
   * One image read without cookies: resolves { bytes, mime }, or null when the image is over
   * `maxBytes`. A failed request, a non-image response or an empty image rejects. The body is
   * streamed, so a chunked or mislabelled length cannot bypass the cap.
   */
  AuroraDocs.fetchImage = function (url, opts) {
    var o = opts || {};
    var max = o.maxBytes === undefined ? 0 : Number(o.maxBytes);
    if (!(max > 0)) max = 0;
    var types = o.types || /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/i;
    return AuroraDocs.request(url, { credentials: 'omit', signal: o.signal }).then(function (response) {
      var mime = responseMime(response);
      var matched = false;
      try { types.lastIndex = 0; matched = types.test(mime); } catch (e) { matched = false; }
      if (!matched) {
        cancelResponseBody(response);
        throw new Error('unsupported image type');
      }
      var headers = response.headers;
      var lengthHeader = headers && typeof headers.get === 'function' ? headers.get('content-length') : null;
      var length = Number(lengthHeader);
      if (max > 0 && lengthHeader !== null && lengthHeader !== undefined && lengthHeader !== ''
          && Number.isFinite(length) && length > max) {
        cancelResponseBody(response);
        return null;
      }
      return readCapped(response, max).then(function (bytes) {
        if (bytes === null) return null;
        if (!bytes.length) throw new Error('empty image');
        return { bytes: bytes, mime: mime };
      });
    });
  };

  AuroraDocs.make = make;
  AuroraDocs.isBlockTag = isBlockTag;
  AuroraDocs.unwrap = unwrap;
  AuroraDocs.merge = merge;
  AuroraDocs.isPlainObject = isPlainObject;

  global.AuroraDocs = AuroraDocs;
})(typeof window !== 'undefined' ? window : this);


/* ===== aurora-sanitize.js ===== */
/* AuroraDocs — sanitiser.
 * Parses HTML in an inert <template> (scripts do not run, images do not load),
 * keeps only allowlisted tags and attributes, and rejects dangerous URLs and CSS.
 * Applied to: initial content, setHTML, insertHTML, paste, save output and code view.
 *
 * The policy (tags, attributes, styles, URL schemes, limits) lives in sanitizer/rules.json.
 * build-sanitize.js writes it into the generated block below and into sanitizer/rules.php;
 * edit the JSON and run npm run build, never the block.
 */
(function (AuroraDocs) {
  'use strict';

  /* >>> generated from sanitizer/rules.json by build-sanitize.js — do not edit <<< */
  var RULES = {
    "tags": [
      "p",
      "br",
      "span",
      "div",
      "section",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "del",
      "ins",
      "sub",
      "sup",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "pre",
      "code",
      "hr",
      "ul",
      "ol",
      "li",
      "a",
      "img",
      "picture",
      "figure",
      "figcaption",
      "video",
      "audio",
      "source",
      "table",
      "caption",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "colgroup",
      "col",
      "form",
      "fieldset",
      "legend",
      "label",
      "input",
      "select",
      "option",
      "optgroup",
      "textarea",
      "button",
      "datalist",
      "details",
      "summary",
      "time"
    ],
    "attrs": {
      "*": [
        "class",
        "style",
        "id",
        "title",
        "dir",
        "lang",
        "aria-label",
        "aria-describedby",
        "aria-hidden",
        "contenteditable"
      ],
      "a": [
        "href",
        "target",
        "rel"
      ],
      "img": [
        "src",
        "srcset",
        "sizes",
        "alt",
        "width",
        "height",
        "loading",
        "decoding",
        "data-decorative",
        "data-aurora-slot",
        "data-aurora-no-resize",
        "data-rotate"
      ],
      "video": [
        "src",
        "poster",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "preload",
        "width",
        "height",
        "playsinline"
      ],
      "audio": [
        "src",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "preload"
      ],
      "source": [
        "src",
        "srcset",
        "sizes",
        "type",
        "media"
      ],
      "ol": [
        "start",
        "type"
      ],
      "li": [
        "value"
      ],
      "td": [
        "colspan",
        "rowspan",
        "scope"
      ],
      "th": [
        "colspan",
        "rowspan",
        "scope"
      ],
      "col": [
        "span"
      ],
      "colgroup": [
        "span"
      ],
      "form": [
        "action",
        "method",
        "target",
        "enctype",
        "autocomplete",
        "novalidate",
        "name",
        "rel"
      ],
      "fieldset": [
        "disabled",
        "name"
      ],
      "legend": [],
      "label": [
        "for"
      ],
      "input": [
        "type",
        "name",
        "value",
        "placeholder",
        "required",
        "disabled",
        "readonly",
        "checked",
        "min",
        "max",
        "step",
        "pattern",
        "autocomplete",
        "minlength",
        "maxlength",
        "size",
        "multiple",
        "accept",
        "list"
      ],
      "select": [
        "name",
        "required",
        "disabled",
        "multiple",
        "size",
        "autocomplete"
      ],
      "option": [
        "value",
        "selected",
        "disabled",
        "label"
      ],
      "optgroup": [
        "label",
        "disabled"
      ],
      "textarea": [
        "name",
        "rows",
        "cols",
        "placeholder",
        "required",
        "disabled",
        "readonly",
        "minlength",
        "maxlength",
        "autocomplete",
        "wrap"
      ],
      "button": [
        "type",
        "name",
        "value",
        "disabled",
        "formmethod",
        "formtarget",
        "formenctype",
        "formnovalidate"
      ],
      "datalist": [
        "id"
      ],
      "time": [
        "datetime"
      ]
    },
    "styles": [
      "color",
      "background-color",
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "line-height",
      "letter-spacing",
      "word-spacing",
      "text-indent",
      "text-decoration",
      "text-align",
      "text-decoration-line",
      "width",
      "height",
      "max-width",
      "margin",
      "margin-left",
      "margin-right",
      "margin-top",
      "margin-bottom",
      "padding",
      "padding-left",
      "border",
      "vertical-align",
      "display",
      "float",
      "transform",
      "left",
      "top",
      "break-before",
      "break-after",
      "break-inside",
      "page-break-before",
      "page-break-after",
      "page-break-inside",
      "list-style",
      "opacity"
    ],
    "urlAttrs": [
      "href",
      "src",
      "poster",
      "action"
    ],
    "schemes": {
      "href": "^(https?:|mailto:|tel:|sms:|#|/|\\.|[^:]*$)",
      "default": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|bmp)|video/|audio/))",
      "img": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|svg\\+xml|bmp)|video/|audio/))"
    },
    "dropWithContent": "^(script|style|iframe|object|embed|noscript|template|frame|frameset|applet|svg|math|link|meta|base)$",
    "dataAttrPattern": "^data-(mention|mention-id|figure-caption|note|page-break|ad-show-if|ad-(?:name|subject|preheader|lang|qr(?:-level)?))$",
    "classPattern": "^[\\w-]{1,64}$",
    "classPrefixDeny": "aurora-",
    "styleValues": {
      "color": "^(?:(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "background-color": "^(?:(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "font-family": "^(?:(?:inherit|\"(?:[a-z0-9 ._-]{1,64})\"|'(?:[a-z0-9 ._-]{1,64})'|[a-z][a-z0-9 -]{1,63})(?: *, *(?:inherit|\"(?:[a-z0-9 ._-]{1,64})\"|'(?:[a-z0-9 ._-]{1,64})'|[a-z][a-z0-9 -]{1,63}))*)$",
      "font-size": "^(?:(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "font-weight": "^(?:(?:normal|bold|bolder|lighter|inherit|[1-9]00|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "font-style": "^(?:(?:normal|italic|oblique|inherit))$",
      "line-height": "^(?:(?:normal|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "letter-spacing": "^(?:(?:normal|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "word-spacing": "^(?:(?:normal|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "text-indent": "^(?:(?:inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "text-decoration": "^(?:(?:none|underline|overline|line-through|inherit)(?: (?:underline|overline|line-through))*)$",
      "text-align": "^(?:(?:left|right|center|justify|start|end|inherit))$",
      "text-decoration-line": "^(?:(?:none|underline|overline|line-through|inherit)(?: (?:underline|overline|line-through))*)$",
      "width": "^(?:(?:auto|none|fit-content|min-content|max-content|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "height": "^(?:(?:auto|none|fit-content|min-content|max-content|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "max-width": "^(?:(?:auto|none|fit-content|min-content|max-content|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "margin": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-left": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-right": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-top": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-bottom": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "padding": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "padding-left": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "border": "^(?:(?:0|none|(?:thin|medium|thick|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)))|(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:thin|medium|thick|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)))|(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "vertical-align": "^(?:(?:baseline|sub|super|top|middle|bottom|text-top|text-bottom|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "display": "^(?:(?:none|block|inline|inline-block|flex|inline-flex|grid|inline-grid|table|table-cell|table-row|contents|list-item|flow-root|inherit))$",
      "float": "^(?:(?:left|right|none|inline-start|inline-end|inherit))$",
      "transform": "^(?:rotate\\(\\s*-?\\d{1,3}(?:\\.\\d+)?deg\\s*\\))$",
      "left": "^(?:(?:auto|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "top": "^(?:(?:auto|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "break-before": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "break-after": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "break-inside": "^(?:(?:auto|avoid|avoid-page|avoid-column|avoid-region|inherit))$",
      "page-break-before": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "page-break-after": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "page-break-inside": "^(?:(?:auto|avoid|avoid-page|avoid-column|avoid-region|inherit))$",
      "list-style": "^(?:(?:none|disc|circle|square|decimal|decimal-leading-zero|lower-roman|upper-roman|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-greek|inside|outside|inherit)(?: (?:disc|circle|square|decimal|decimal-leading-zero|lower-roman|upper-roman|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-greek|inside|outside)){0,2})$",
      "opacity": "^(?:(?:0(?:\\.\\d+)?|1(?:\\.0+)?|\\.\\d+|[0-9]{1,3}%|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "default": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)|auto|none|inherit|normal)(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)|auto|none)){0,3})$"
    },
    "youtubeEmbed": "^https://www.youtube-nocookie.com/embed/[A-Za-z0-9_-]{11}$",
    "youtubeAttrs": [
      "src",
      "width",
      "height",
      "title",
      "allow",
      "allowfullscreen",
      "frameborder",
      "loading",
      "referrerpolicy"
    ],
    "version": 1,
    "policyHash": "sha256:321d26b18bc0b573ce925ec91e413feb89f0772bc15974314627b67348a303f2"
  };
  /* <<< generated <<< */

  // A deep copy, so one instance's sanitize overrides cannot change the shared policy.
  var DEFAULT_ALLOWED = {
    tags: RULES.tags.slice(),
    attrs: (function () {
      var out = {};
      Object.keys(RULES.attrs).forEach(function (k) { out[k] = RULES.attrs[k].slice(); });
      return out;
    })(),
    styles: RULES.styles.slice()
  };

  var URL_ATTRS = {};
  RULES.urlAttrs.forEach(function (a) { URL_ATTRS[a] = 1; });

  // data: is limited to image, video and audio. SVG is allowed only as an <img> source: it cannot
  // run in an image, and shipped templates carry an inline SVG logo. A link to an SVG data: URL is
  // refused, because a URL that can be navigated to is the form that matters. Inline <svg> markup is
  // dropped as an active-content vector in every case.
  var SAFE_HREF = new RegExp(RULES.schemes.href, 'i');
  var SAFE_SCHEME = new RegExp(RULES.schemes.default, 'i');
  var SAFE_SCHEME_IMG = new RegExp(RULES.schemes.img, 'i');
  var DROP_WITH_CONTENT = new RegExp(RULES.dropWithContent, 'i');
  var DATA_ATTR = new RegExp(RULES.dataAttrPattern);
  var CLASS_PATTERN = new RegExp(RULES.classPattern);
  var CLASS_PREFIX_DENY = RULES.classPrefixDeny;
  var STYLE_VALUES = {};
  Object.keys(RULES.styleValues).forEach(function (prop) {
    STYLE_VALUES[prop] = new RegExp(RULES.styleValues[prop], 'i');
  });

  function newReport() {
    return {
      policyVersion: RULES.version,
      policyHash: RULES.policyHash,
      changed: false,
      counts: { tags: 0, unwrapped: 0, attributes: 0, styles: 0, urls: 0, values: 0 },
      reasons: []
    };
  }

  function note(report, kind, target, reason) {
    if (!report) return;
    report.counts[kind] += 1;
    report.reasons.push({ kind: kind, target: String(target), reason: reason });
    report.changed = true;
  }

  function mergeAllowed(custom) {
    if (!custom) return DEFAULT_ALLOWED;
    var out = { tags: DEFAULT_ALLOWED.tags.slice(), attrs: {}, styles: DEFAULT_ALLOWED.styles.slice() };
    Object.keys(DEFAULT_ALLOWED.attrs).forEach(function (k) { out.attrs[k] = DEFAULT_ALLOWED.attrs[k].slice(); });
    if (custom.addTags) out.tags = out.tags.concat(custom.addTags);
    if (custom.removeTags) {
      out.tags = out.tags.filter(function (t) { return custom.removeTags.indexOf(t) < 0; });
      // iframe is special-cased rather than listed, so removing it has to be recorded separately.
      out.noIframes = custom.removeTags.indexOf('iframe') >= 0;
    }
    if (custom.addAttrs) Object.keys(custom.addAttrs).forEach(function (k) {
      out.attrs[k] = (out.attrs[k] || []).concat(custom.addAttrs[k]);
    });
    if (custom.addStyles) out.styles = out.styles.concat(custom.addStyles);
    return out;
  }

  /** True when the URL is safe. allowSvgData is set only for an <img> source (see SAFE_SCHEME_IMG). */
  // The conditional expression grammar the forms runtime evaluates. Terms are field names with an
  // optional operator and value; `&` is AND, `|` is OR. Keep this in step with sanitize.php and
  // server/render.mjs: a saved form must not lose a valid expression during a round trip.
  function safeShowIf(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text || text.length > 500 || /[\u0000-\u001F\u007F<>]/.test(text)) return false;
    return text.split('|').every(function (group) {
      return group.split('&').every(function (term) {
        return /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}(?:(?:!=|~=|\^=|\$=|=)[^&|]{0,160})?$/.test(term.trim());
      });
    });
  }

  /**
   * The one URL policy shared with scripts/link-policy.mjs, server/render.mjs and PHP.
   * Options: allowData (default false), allowSvg (only with allowData), allowContact (default true).
   * A data: URL never passes unless allowData is true. Backslashes are refused so a URL parser
   * cannot treat them as a path separator or a scheme escape.
   */
  function isSafeUrlPolicy(value, opts) {
    var o = opts || {};
    var v = String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!v || v.indexOf('\\') >= 0) return false;
    if (/^(javascript|vbscript|livescript):/i.test(v)) return false;
    if (/^data:/i.test(v)) {
      if (!o.allowData) return false;
      return (o.allowSvg ? SAFE_SCHEME_IMG : SAFE_SCHEME).test(v);
    }
    if (o.allowContact === false && /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:/i.test(v)) return false;
    return SAFE_HREF.test(v);
  }

  /** Content sanitising keeps data: images and media and adds SVG data for an <img> source. */
  function safeUrl(value, allowSvgData) {
    return isSafeUrlPolicy(value, { allowData: true, allowSvg: !!allowSvgData });
  }

  AuroraDocs.isSafeUrl = isSafeUrlPolicy;

  // srcset is a comma-separated list of URLs with descriptors, so safeUrl cannot check it as one
  // string. Each candidate's URL must be relative or http(s): never data:, javascript: or another
  // scheme. A descriptor must be a positive number with w or x, and each may appear once; a list
  // with no useful bound is refused so a pasted attribute cannot make the browser guess.
  // (A data: image still travels through the single src attribute, which safeUrl checks.)
  var MAX_SRCSET_CANDIDATES = 12;
  function safeSrcset(value) {
    var parts = String(value || '').split(',');
    if (parts.length > MAX_SRCSET_CANDIDATES) return false;
    var seen = Object.create(null);
    for (var i = 0; i < parts.length; i++) {
      var tokens = parts[i].trim().split(/\s+/);
      if (!tokens.length || tokens.length > 2) return false;
      var url = tokens[0];
      if (!url || /[\u0000-\u001F\u007F]/.test(url)) return false;
      if (/^data:/i.test(url)) return false;
      if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:/i.test(url)) return false;
      if (tokens.length === 2) {
        var d = tokens[1];
        if (!/^\d+(?:\.\d+)?[wx]$/.test(d) || parseFloat(d) <= 0 || seen[d]) return false;
        seen[d] = true;
      }
    }
    return true;
  }

  function filterStyle(css, allowedProps, report, tag) {
    var kept = [];
    String(css || '').split(';').forEach(function (decl) {
      if (!decl.trim()) return;
      var idx = decl.indexOf(':');
      if (idx < 0) {
        note(report, 'styles', tag + '@' + (decl.trim().slice(0, 40) || 'style'), 'malformed style declaration');
        return;
      }
      var prop = decl.slice(0, idx).trim().toLowerCase();
      var val = decl.slice(idx + 1).trim();
      if (allowedProps.indexOf(prop) < 0) {
        note(report, 'styles', tag + '@' + (prop || 'style'), 'style property not allowed');
        return;
      }
      if (!val || /[\u0000-\u001F\u007F<>]/.test(val)) {
        note(report, 'styles', tag + '@' + prop, 'unsafe style value');
        return;
      }
      val = val.replace(/\s+/g, ' ');
      // Each property has its own allowlist pattern in rules.json; custom properties use default.
      var pattern = STYLE_VALUES[prop] || STYLE_VALUES.default;
      if (!pattern || !pattern.test(val)) {
        note(report, 'styles', tag + '@' + prop, 'unsafe style value');
        return;
      }
      kept.push(prop + ': ' + val);
    });
    return kept.join('; ');
  }

  // The only iframe that may pass: a YouTube embed, with its own host and a bare 11-character video ID.
  // Any other iframe is still removed. The attributes an embed may keep are fixed here as well.
  var YT_EMBED = new RegExp(RULES.youtubeEmbed);
  var YT_ATTRS = RULES.youtubeAttrs;

  function cleanYouTubeIframe(el, report) {
    var src = (el.getAttribute('src') || '').trim();
    if (!YT_EMBED.test(src)) return false;
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      if (YT_ATTRS.indexOf(attr.name.toLowerCase()) < 0) {
        note(report, 'attributes', 'iframe@' + attr.name.toLowerCase(), 'attribute not allowed');
        el.removeAttribute(attr.name);
      }
    });
    el.setAttribute('src', src);
    el.setAttribute('loading', 'lazy');
    el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    el.setAttribute('allowfullscreen', '');
    el.removeAttribute('srcdoc');
    // An iframe is an empty frame; any fallback children are untrusted markup that must not
    // become active if a downstream step unwraps the frame.
    while (el.firstChild) el.removeChild(el.firstChild);
    return true;
  }

  function cleanNode(node, cfg, allowTags, depth, report) {
    if (depth > 200) {
      if (node.nodeType === 1) note(report, 'tags', node.nodeName.toLowerCase(), 'nesting limit');
      node.parentNode && node.parentNode.removeChild(node);
      return;
    }
    var child = node.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child.nodeType === 8) { // comment
        node.removeChild(child);
      } else if (child.nodeType === 1) {
        var name = child.nodeName.toLowerCase();
        if (name === 'iframe') {
          // Only a YouTube embed is kept, with its attributes fixed. Any other iframe is removed,
          // and a host that removes iframe from the allowlist removes embeds with them.
          if (cfg.noIframes) {
            note(report, 'tags', 'iframe', 'iframe not allowed');
            node.removeChild(child);
          } else if (!cleanYouTubeIframe(child, report)) {
            note(report, 'tags', 'iframe', 'unsafe iframe removed');
            node.removeChild(child);
          }
        } else if (DROP_WITH_CONTENT.test(name)) {
          note(report, 'tags', name, 'element removed with content');
          node.removeChild(child);
        } else if (allowTags.indexOf(name) < 0) {
          // unknown wrapper: keep its text, drop the tag
          note(report, 'unwrapped', name, 'unknown element unwrapped');
          cleanNode(child, cfg, allowTags, depth + 1, report);
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          node.removeChild(child);
        } else {
          cleanAttributes(child, name, cfg, report);
          cleanNode(child, cfg, allowTags, depth + 1, report);
        }
      } else if (child.nodeType !== 3) {
        node.removeChild(child);
      }
      child = next;
    }
  }

  function cleanAttributes(el, name, cfg, report) {
    var allowed = (cfg.attrs['*'] || []).concat(cfg.attrs[name] || []);
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      var an = attr.name.toLowerCase();
      if (an.indexOf('on') === 0) {
        note(report, 'attributes', name + '@' + an, 'event handler not allowed');
        el.removeAttribute(attr.name);
        return;
      }
      if (allowed.indexOf(an) < 0 && !DATA_ATTR.test(an)) {
        note(report, 'attributes', name + '@' + an, 'attribute not allowed');
        el.removeAttribute(attr.name);
        return;
      }
      // The conditional selector decides behaviour later, so pin it to a field name and value.
      if (an === 'data-ad-show-if' && !safeShowIf(attr.value)) {
        note(report, 'values', name + '@' + an, 'invalid conditional expression');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'contenteditable' && String(attr.value).toLowerCase() !== 'false') {
        note(report, 'values', name + '@' + an, 'invalid contenteditable value');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'aria-hidden' && !/^(true|false)$/i.test(String(attr.value).trim())) {
        note(report, 'values', name + '@' + an, 'invalid aria-hidden value');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'style') {
        if (!String(attr.value).trim()) {
          note(report, 'attributes', name + '@style', 'empty style');
          el.removeAttribute('style');
          return;
        }
        var st = filterStyle(attr.value, cfg.styles, report, name);
        if (st) el.setAttribute('style', st); else el.removeAttribute('style');
        return;
      }
      if (URL_ATTRS[an] && !safeUrl(attr.value, an === 'src' && name === 'img')) {
        note(report, 'urls', name + '@' + an, 'unsafe URL');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'srcset' && !safeSrcset(attr.value)) {
        note(report, 'urls', name + '@' + an, 'unsafe srcset');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'class') {
        var droppedClass = 0;
        var cls = attr.value.split(/\s+/).filter(function (c) {
          if (!c) return false;
          var ok = CLASS_PATTERN.test(c) && c.indexOf(CLASS_PREFIX_DENY) !== 0;
          if (!ok) droppedClass += 1;
          return ok;
        });
        for (var ci = 0; ci < droppedClass; ci++) note(report, 'values', name + '@class', 'unsafe class token');
        if (cls.length) el.setAttribute('class', cls.join(' ')); else el.removeAttribute('class');
      }
    });
    if (name === 'a') {
      var target = el.getAttribute('target');
      if (target && target !== '_blank' && target !== '_self') {
        note(report, 'values', 'a@target', 'target not allowed');
        el.removeAttribute('target');
      }
      if (el.hasAttribute('target') && allowed.indexOf('rel') >= 0) ensureRel(el);
    }
    cleanFormAttributes(el, name, allowed, report);
  }

  // A link with a target must also carry both noopener and noreferrer. Existing rel tokens stay
  // in order; only the missing ones are appended. sanitize.php and render.mjs apply the same rule.
  function ensureRel(el) {
    var tokens = (el.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
    var lower = tokens.map(function (token) { return token.toLowerCase(); });
    if (lower.indexOf('noopener') < 0) tokens.push('noopener');
    if (lower.indexOf('noreferrer') < 0) tokens.push('noreferrer');
    el.setAttribute('rel', tokens.join(' '));
  }

  // Form controls are allowed so the forms plugin can save a real form. The attributes that decide
  // where data goes or what a control does are pinned to a short safe set; everything else is just
  // text. Form controls never execute script, and a URL-valued action still goes through safeUrl().
  var FORM_TAGS = { form: 1, fieldset: 1, legend: 1, label: 1, input: 1, select: 1, option: 1,
    optgroup: 1, textarea: 1, button: 1, datalist: 1 };
  var INPUT_TYPES = { text: 1, email: 1, search: 1, tel: 1, url: 1, number: 1, range: 1, date: 1,
    time: 1, 'datetime-local': 1, month: 1, week: 1, color: 1, checkbox: 1, radio: 1, submit: 1,
    reset: 1, button: 1 };
  var FORM_ENCTYPES = { 'application/x-www-form-urlencoded': 1, 'multipart/form-data': 1, 'text/plain': 1 };
  var FORM_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/;
  function dropInvalid(el, attr, ok, report, tag) {
    if (!ok) {
      note(report, 'values', tag + '@' + attr, 'invalid form value');
      el.removeAttribute(attr);
    }
  }
  function cleanFormAttributes(el, name, allowed, report) {
    if (!FORM_TAGS[name]) return;
    if (name === 'form') {
      var method = String(el.getAttribute('method') || '').toLowerCase();
      if (method && method !== 'get' && method !== 'post') {
        note(report, 'values', 'form@method', 'invalid form value');
        el.removeAttribute('method');
      }
      var target = el.getAttribute('target');
      if (target && ['_self', '_blank', '_parent', '_top'].indexOf(target) < 0) {
        note(report, 'values', 'form@target', 'target not allowed');
        el.removeAttribute('target');
      }
      var enctype = String(el.getAttribute('enctype') || '').toLowerCase();
      if (enctype && !FORM_ENCTYPES[enctype]) {
        note(report, 'values', 'form@enctype', 'invalid form value');
        el.removeAttribute('enctype');
      }
      if (el.getAttribute('target') === '_blank' && allowed.indexOf('rel') >= 0) ensureRel(el);
    }
    if (name === 'input') {
      var type = String(el.getAttribute('type') || 'text').toLowerCase();
      if (!INPUT_TYPES[type]) {
        note(report, 'values', 'input@type', 'invalid form value');
        el.removeAttribute('type');
      } else if (type !== 'text') el.setAttribute('type', type);
    }
    if (name === 'button') {
      var btype = String(el.getAttribute('type') || 'submit').toLowerCase();
      if (btype !== 'submit' && btype !== 'reset' && btype !== 'button') {
        note(report, 'values', 'button@type', 'invalid form value');
        el.removeAttribute('type');
      }
      var bmethod = String(el.getAttribute('formmethod') || '').toLowerCase();
      if (bmethod && bmethod !== 'get' && bmethod !== 'post') {
        note(report, 'values', 'button@formmethod', 'invalid form value');
        el.removeAttribute('formmethod');
      }
      var btarget = el.getAttribute('formtarget');
      if (btarget && ['_self', '_blank', '_parent', '_top'].indexOf(btarget) < 0) {
        note(report, 'values', 'button@formtarget', 'target not allowed');
        el.removeAttribute('formtarget');
      }
    }
    if (name === 'input' || name === 'select' || name === 'textarea' || name === 'button') {
      var fieldName = el.getAttribute('name');
      if (fieldName !== null) dropInvalid(el, 'name', FORM_NAME.test(fieldName), report, name);
    }
    ['rows', 'cols', 'size', 'minlength', 'maxlength', 'span'].forEach(function (attr) {
      if (!el.hasAttribute(attr)) return;
      var n = Number(el.getAttribute(attr));
      if (!isFinite(n) || n < 0 || n > 10000) {
        note(report, 'values', name + '@' + attr, 'invalid form value');
        el.removeAttribute(attr);
      } else el.setAttribute(attr, String(Math.floor(n)));
    });
    ['min', 'max', 'step'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v !== null && (v.length > 40 || /[\u0000-\u001F\u007F<>]/.test(v))) {
        note(report, 'values', name + '@' + attr, 'invalid form value');
        el.removeAttribute(attr);
      }
    });
    var pattern = el.getAttribute('pattern');
    if (pattern !== null && (pattern.length > 200 || /[\u0000-\u001F\u007F]/.test(pattern))) {
      note(report, 'values', name + '@pattern', 'invalid form value');
      el.removeAttribute('pattern');
    }
    var list = el.getAttribute('list');
    if (list !== null && !FORM_NAME.test(list)) {
      note(report, 'values', name + '@list', 'invalid form value');
      el.removeAttribute('list');
    }
    var forId = el.getAttribute('for');
    if (forId !== null && !FORM_NAME.test(forId)) {
      note(report, 'values', name + '@for', 'invalid form value');
      el.removeAttribute('for');
    }
  }

  /**
   * Sanitises an HTML string. Reuses the instance config through options.sanitize. Pass a DOM
   * document as the third argument to run without a browser (Node with jsdom or linkedom).
   */
  function runSanitize(html, custom, doc, report) {
    var cfg = mergeAllowed(custom);
    var d = doc || document;
    var tpl = d.createElement('template');
    // The sink used to parse untrusted markup; under Trusted Types it needs the editor's policy.
    // The sanitiser also runs on its own (server tests, jsdom), where the helper may not exist.
    var markup = String(html == null ? '' : html);
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(tpl, markup);
    else if (AuroraDocs && typeof AuroraDocs.html === 'function') tpl.innerHTML = AuroraDocs.html(markup);
    else tpl.innerHTML = markup;
    var frag = tpl.content;
    cleanNode(frag, cfg, cfg.tags, 0, report);
    // Editing area roots that are not blocks would break layout; keep the rest.
    var wrap = d.createElement('div');
    wrap.appendChild(frag);
    return wrap.innerHTML;
  }

  AuroraDocs.sanitize = function (html, custom, doc) {
    return runSanitize(html, custom, doc, null);
  };

  /** Same as sanitize(), plus structured counts and reasons for every dropped item. */
  AuroraDocs.sanitizeReport = function (html, custom, doc) {
    var report = newReport();
    var clean = runSanitize(html, custom, doc, report);
    return { html: clean, report: report };
  };

  AuroraDocs.SANITIZE_POLICY = Object.freeze({ version: RULES.version, hash: RULES.policyHash });
  AuroraDocs.DEFAULT_ALLOWED = DEFAULT_ALLOWED;
})(window.AuroraDocs);


/* ===== aurora-format.js ===== */
/* AuroraDocs — formatting engine.
 * All edits are DOM operations on Ranges. Nothing here calls document.execCommand().
 *   - inline tags (bold, italic, ...) and style spans (colour, font, size) are
 *     applied by wrapping text nodes; removal splits ancestors around the text.
 *   - block types, alignment, nested lists and indentation work on the nearest block.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var ZWSP = '\u200B';

  var TAG_FOR = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', sub: 'sub', sup: 'sup', code: 'code' };
  var BLOCK_NAMES = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'FIGCAPTION', 'DIV', 'DT', 'DD'];
  var STRIP_TAGS = ['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'INS', 'SUB', 'SUP', 'CODE', 'SPAN', 'FONT', 'MARK', 'A'];

  /* ---------- DOM helpers ---------- */

  function tagPred(names) {
    return function (el) { return el.nodeType === 1 && names.indexOf(el.nodeName) >= 0; };
  }
  function stylePred(prop) {
    return function (el) { return el.nodeType === 1 && el.nodeName === 'SPAN' && el.style.getPropertyValue(prop) !== ''; };
  }

  function findAncestor(node, pred, stop) {
    var n = node.parentNode;
    while (n && n !== stop) {
      if (pred(n)) return n;
      n = n.parentNode;
    }
    return null;
  }

  // Splits `stop` so that everything after `node` (within stop) moves to a clone placed after stop.
  function splitAfter(node, stop) {
    var cur = node;
    while (cur !== stop) {
      var parent = cur.parentNode;
      if (cur.nextSibling) {
        var clone = parent.cloneNode(false);
        while (cur.nextSibling) clone.appendChild(cur.nextSibling);
        parent.parentNode.insertBefore(clone, parent.nextSibling);
      }
      cur = parent;
    }
  }
  // Mirror of splitAfter: everything before `node` moves to a clone placed before stop.
  function splitBefore(node, stop) {
    var cur = node;
    while (cur !== stop) {
      var parent = cur.parentNode;
      if (cur.previousSibling) {
        var clone = parent.cloneNode(false);
        while (cur.previousSibling) clone.insertBefore(cur.previousSibling, clone.firstChild);
        parent.parentNode.insertBefore(clone, parent);
      }
      cur = parent;
    }
  }
  // After this, `stop` contains only the ancestry of `node`.
  function isolate(node, stop) {
    splitAfter(node, stop);
    splitBefore(node, stop);
    return stop;
  }

  function unwrap(el) {
    var parent = el.parentNode;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }

  function onlyStyleLeft(el) {
    if (el.getAttribute('style') === '') el.removeAttribute('style');
    return el.attributes.length === 0;
  }

  function sameAttrs(a, b) {
    if (a.attributes.length !== b.attributes.length) return false;
    for (var i = 0; i < a.attributes.length; i++) {
      var at = a.attributes[i];
      if (b.getAttribute(at.name) !== at.value) return false;
    }
    return true;
  }

  function wrapNodes(nodes, makeEl) {
    var last = null;
    nodes.forEach(function (n) {
      var prev = n.previousSibling;
      var proto = makeEl();
      if (last && last.parentNode === n.parentNode && last.nextSibling === n) {
        last.appendChild(n);
        return;
      }
      if (prev && prev.nodeType === 1 && prev.nodeName === proto.nodeName && sameAttrs(prev, proto)) {
        prev.appendChild(n);
        last = prev;
        return;
      }
      n.parentNode.insertBefore(proto, n);
      proto.appendChild(n);
      last = proto;
    });
  }

  // Text nodes wholly inside range, with boundary text nodes split so each node is fully in or out.
  function textNodesInRange(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) root = root.parentNode;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var candidates = [];
    var n;
    while ((n = walker.nextNode())) {
      if (range.intersectsNode(n)) candidates.push(n);
    }
    var out = [];
    candidates.forEach(function (node) {
      var s = node === range.startContainer ? range.startOffset : 0;
      var e = node === range.endContainer ? range.endOffset : node.length;
      if (e <= s || e === 0 || s >= node.length) return;
      if (e < node.length) node.splitText(e);
      var target = s > 0 ? node.splitText(s) : node;
      if (target.length) out.push(target);
    });
    return out;
  }

  function nearestBlock(editable, node) {
    var n = node.nodeType === 3 ? node.parentNode : node;
    while (n && n !== editable) {
      if (n.nodeType === 1 && BLOCK_NAMES.indexOf(n.nodeName) >= 0) return n;
      n = n.parentNode;
    }
    return null;
  }

  function sameSelectedLines(a, b) { return a === b; }

  /* ---------- selection helpers (used by the formatter) ---------- */

  P._rangeForFormat = function () {
    var r = this._currentRange();
    if (!r) r = this._ensureRange();
    return r;
  };

  /** Collapsed carets get a zero-width marker so formatting can apply to the next typed text. */
  P._prepareInlineTargets = function (range) {
    if (range.collapsed) {
      var marker = document.createTextNode(ZWSP);
      range.insertNode(marker);
      var r = document.createRange();
      r.selectNodeContents(marker);
      this._setSelectionRange(r);
      return { nodes: [marker], collapsed: true };
    }
    return { nodes: textNodesInRange(range), collapsed: false };
  };

  P._finishInlineTargets = function (info) {
    if (!info.nodes.length) return;
    var first = info.nodes[0], last = info.nodes[info.nodes.length - 1];
    var r = document.createRange();
    if (info.collapsed) {
      r.setStart(last, last.length);
      r.collapse(true);
    } else {
      r.setStart(first, 0);
      r.setEnd(last, last.length);
    }
    this._setSelectionRange(r);
  };

  /* ---------- inline formatting ---------- */

  /** Toggles bold/italic/underline/strike/sub/sup/code on the selection. */
  P.toggleInline = function (name) {
    var tag = TAG_FOR[name];
    if (!tag) return;
    this._pushHistory();
    var range = this._rangeForFormat();
    var info = this._prepareInlineTargets(range);
    var pred = tagPred([tag.toUpperCase()]);
    var ed = this.editable;
    var allActive = info.nodes.length > 0 && info.nodes.every(function (n) { return !!findAncestor(n, pred, ed); });
    if (allActive) {
      info.nodes.forEach(function (n) { removeWrapper(n, pred, ed, function () { return true; }); });
    } else {
      info.nodes.forEach(function (n) {
        if (!findAncestor(n, pred, ed)) wrapNodes([n], function () { return document.createElement(tag); });
      });
    }
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  // Isolates `node` from each matching ancestor, then unwraps that ancestor.
  function removeWrapper(node, pred, stop, unwrapIt) {
    var guard = 0, a;
    while ((a = findAncestor(node, pred, stop)) && guard++ < 200) {
      isolate(node, a);
      if (unwrapIt(a)) unwrap(a);
    }
  }

  /** Applies a CSS property as an inline span over the selection. value=null removes it. */
  P.applyInlineStyle = function (prop, value) {
    this._pushHistory();
    var ed = this.editable;
    var range = this._rangeForFormat();
    var info = this._prepareInlineTargets(range);
    var pred = stylePred(prop);
    info.nodes.forEach(function (n) {
      removeWrapper(n, pred, ed, function (el) {
        el.style.removeProperty(prop);
        return onlyStyleLeft(el);
      });
    });
    if (value) {
      wrapNodes(info.nodes, function () {
        var s = document.createElement('span');
        s.style.setProperty(prop, value);
        return s;
      });
    }
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  /** Removes all inline formatting (and links) from the selection; block styles are kept. */
  P.clearFormatting = function () {
    this._pushHistory();
    var ed = this.editable;
    var info = this._prepareInlineTargets(this._rangeForFormat());
    var pred = tagPred(STRIP_TAGS);
    info.nodes.forEach(function (n) {
      removeWrapper(n, pred, ed, function () { return true; });
    });
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  /** Reports whether an inline format is active at the caret or across the whole selection. */
  P.isInlineActive = function (name) {
    var range = this._currentRange();
    if (!range) return false;
    var pred = name === 'font-family' ? null : tagPred([TAG_FOR[name].toUpperCase()]);
    if (!pred) return false;
    var ed = this.editable;
    if (range.collapsed) {
      var node = range.startContainer.nodeType === 3 ? range.startContainer : range.startContainer;
      return !!(node && node !== ed && findAncestor(node.nodeType === 3 ? node : node, pred, ed));
    }
    var nodes = textNodesProbe(range);
    return nodes.length > 0 && nodes.every(function (n) { return !!findAncestor(n, pred, ed); });
  };

  // Like textNodesInRange but without splitting, so it can be used for state checks.
  function textNodesProbe(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) return range.toString() ? [root] : [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var out = [], n;
    while ((n = walker.nextNode())) if (range.intersectsNode(n) && n.length) out.push(n);
    return out;
  }

  /* ---------- block formatting ---------- */

  /** Blocks touched by the current selection (nearest block of each text node). */
  P._selectedBlocks = function () {
    var range = this._currentRange() || this._ensureRange();
    var ed = this.editable;
    var blocks = [];
    function add(b) { if (b && blocks.indexOf(b) < 0) blocks.push(b); }
    if (range.collapsed) { add(nearestBlock(ed, range.startContainer)); return blocks; }
    textNodesProbe(range).forEach(function (n) { add(nearestBlock(ed, n)); });
    if (!blocks.length) add(nearestBlock(ed, range.startContainer));
    return blocks;
  };

  /** Sets block type: p, h1, h2, h3, h4, h5, h6, pre, or blockquote (wraps the block). */
  P.setBlockType = function (tag) {
    this._pushHistory();
    var ed = this.editable;
    this._selectedBlocks().forEach(function (block) {
      if (/^(LI|TD|TH|FIGCAPTION|DT|DD)$/.test(block.nodeName)) return;
      if (tag === 'blockquote') {
        if (block.parentNode.nodeName === 'BLOCKQUOTE') {
          unwrap(block.parentNode);
          return;
        }
        var bq = document.createElement('blockquote');
        block.parentNode.insertBefore(bq, block);
        bq.appendChild(block);
        return;
      }
      tag = tag.toLowerCase();
      if (block.nodeName.toLowerCase() === tag) return;
      var el = document.createElement(tag);
      Array.prototype.slice.call(block.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
      while (block.firstChild) el.appendChild(block.firstChild);
      block.parentNode.replaceChild(el, block);
    });
    // restore a valid selection after block replacement
    this.afterEdit();
  };

  /** Current block-type value for the toolbar: p, h1..h6, pre, blockquote. */
  P.getBlockType = function () {
    var ed = this.editable;
    var sel = this._currentRange();
    if (!sel) return 'p';
    var b = nearestBlock(ed, sel.startContainer);
    if (!b) return 'p';
    if (b.parentNode && b.parentNode.nodeName === 'BLOCKQUOTE') return 'blockquote';
    var n = b.nodeName.toLowerCase();
    return /^(h[1-6]|pre)$/.test(n) ? n : 'p';
  };

  /** text-align on each selected block. value: left | center | right | justify | '' */
  P.setAlign = function (value) {
    this._pushHistory();
    this._selectedBlocks().forEach(function (b) {
      if (value) b.style.textAlign = value; else b.style.removeProperty('text-align');
      if (b.getAttribute('style') === '') b.removeAttribute('style');
    });
    this.afterEdit();
  };

  /** Adds a CSS class to the nearest block (used by the class context-menu plugin). */
  P.setBlockClass = function (className) {
    this._pushHistory();
    var ed = this.editable;
    var range = this._currentRange();
    var target = range ? (nearestBlock(ed, range.startContainer) || null) : null;
    if (!target) return false;
    var classes = (target.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    if (className && classes.indexOf(className) < 0) classes.push(className);
    if (!className) classes = [];
    if (classes.length) target.setAttribute('class', classes.join(' ')); else target.removeAttribute('class');
    this.afterEdit();
    return true;
  };

  /* ---------- lists (nested) ---------- */

  function listParent(li) {
    var p = li.parentNode;
    return p && (p.nodeName === 'UL' || p.nodeName === 'OL') ? p : null;
  }

  // Converts one list item into a paragraph, isolating it from its list first.
  function liToParagraph(li) {
    var list = listParent(li);
    if (!list) return;
    isolate(li, list);
    var p = document.createElement('p');
    var nested = [];
    while (li.firstChild) {
      var c = li.firstChild;
      if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')) nested.push(li.removeChild(c));
      else p.appendChild(li.removeChild(c));
    }
    if (!p.firstChild) p.appendChild(document.createElement('br'));
    // A list nested in a list item stays nested under the paragraph's position.
    var parent = list.parentNode;
    parent.insertBefore(p, list);
    nested.forEach(function (n) { parent.insertBefore(n, list); });
    parent.removeChild(list);
  }

  function replaceListTag(list, tag) {
    var el = document.createElement(tag);
    Array.prototype.slice.call(list.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
    while (list.firstChild) el.appendChild(list.firstChild);
    list.parentNode.replaceChild(el, list);
    return el;
  }

  /** Toggles a bullet (UL) or numbered (OL) list over the selected blocks. */
  P.toggleList = function (type) {
    this._pushHistory();
    var tag = type === 'ol' ? 'OL' : 'UL';
    var blocks = this._selectedBlocks();
    var allSame = blocks.length > 0 && blocks.every(function (b) {
      return b.nodeName === 'LI' && listParent(b) && listParent(b).nodeName === tag;
    });
    if (allSame) {
      blocks.forEach(liToParagraph);
      this.afterEdit();
      return;
    }
    // Convert list items of the other type first.
    blocks.forEach(function (b) {
      var lp = b.nodeName === 'LI' && listParent(b);
      if (lp && lp.nodeName !== tag && lp.parentNode) {
        // only convert a list once, and only if it is wholly selected or the item is alone
        replaceListTag(lp, tag);
      }
    });
    var pending = this._selectedBlocks().filter(function (b) {
      return !(b.nodeName === 'LI' && listParent(b) && listParent(b).nodeName === tag);
    });
    var groups = [];
    pending.forEach(function (b) {
      if (!b.parentNode || /^(TD|TH)$/.test(b.nodeName)) return;
      var last = groups[groups.length - 1];
      if (last && last.parent === b.parentNode && last.end === b.previousElementSibling) {
        last.items.push(b);
        last.end = b;
      } else {
        groups.push({ parent: b.parentNode, items: [b], end: b });
      }
    });
    groups.forEach(function (g) {
      var list = document.createElement(tag === 'OL' ? 'ol' : 'ul');
      g.parent.insertBefore(list, g.items[0]);
      g.items.forEach(function (b) {
        if (b.nodeName === 'LI') {
          list.appendChild(b);
          return;
        }
        var li = document.createElement('li');
        while (b.firstChild) li.appendChild(b.firstChild);
        if (!li.firstChild) li.appendChild(document.createElement('br'));
        list.appendChild(li);
        b.parentNode && b.parentNode.removeChild(b);
      });
    });
    this.afterEdit();
  };

  /** Indents selected list items under the previous item, or blocks by a margin. */
  P.indent = function () { this._changeIndent(1); };
  P.outdent = function () { this._changeIndent(-1); };

  P._changeIndent = function (dir) {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    blocks.forEach(function (b) {
      if (b.nodeName === 'LI') {
        if (dir > 0) indentItem(b); else outdentItem(b);
      } else if (!/^(TD|TH)$/.test(b.nodeName)) {
        var cur = parseFloat(b.style.marginLeft) || 0;
        var next = Math.max(0, cur + dir * 40);
        if (next) b.style.marginLeft = next + 'px'; else b.style.removeProperty('margin-left');
        if (b.getAttribute('style') === '') b.removeAttribute('style');
      }
    });
    this.afterEdit();
  };

  function indentItem(li) {
    var list = listParent(li);
    var prev = li.previousElementSibling;
    if (!list || !prev || prev.nodeName !== 'LI') return;
    var subTag = list.nodeName;
    var sub = null;
    for (var c = prev.lastElementChild; c; c = c.previousElementSibling) {
      if (c.nodeName === subTag) { sub = c; break; }
    }
    if (!sub) {
      sub = document.createElement(subTag.toLowerCase());
      prev.appendChild(sub);
    }
    sub.appendChild(li);
  }

  function outdentItem(li) {
    var list = listParent(li);
    if (!list) return;
    var parentLi = list.parentNode;
    if (!parentLi || parentLi.nodeName !== 'LI') {
      liToParagraph(li);
      return;
    }
    // items after li stay nested under li, so they keep their position in the tree
    var trailing = [];
    for (var n = li.nextElementSibling; n; n = n.nextElementSibling) trailing.push(n);
    if (trailing.length) {
      var sub = document.createElement(list.nodeName.toLowerCase());
      trailing.forEach(function (t) { sub.appendChild(t); });
      li.appendChild(sub);
    }
    parentLi.parentNode.insertBefore(li, parentLi.nextSibling);
    if (!list.firstElementChild) list.parentNode.removeChild(list);
  }

  /* ---------- text case ---------- */

  function wordRangeAtCaret(ed, range) {
    var node = range.startContainer;
    var offset = range.startOffset;
    if (node.nodeType === 3) { /* text node */ }
    else if (node.nodeType === 1) {
      var child = node.childNodes[Math.min(offset, node.childNodes.length - 1)];
      if (child && child.nodeType === 3) { node = child; offset = 0; }
      else if (child && child.firstChild && child.firstChild.nodeType === 3) { node = child.firstChild; offset = 0; }
      else if (offset > 0 && node.childNodes[offset - 1] && node.childNodes[offset - 1].nodeType === 3) {
        node = node.childNodes[offset - 1]; offset = node.nodeValue.length;
      } else return null;
    } else return null;
    if (!ed.editable.contains(node)) return null;
    var text = node.nodeValue || '';
    if (!text) return null;
    var pos = Math.max(0, Math.min(offset, text.length));
    var start = pos, end = pos;
    if (pos === text.length || /\s/.test(text.charAt(pos))) {
      while (start > 0 && /\s/.test(text.charAt(start - 1))) start--;
      end = start;
      while (start > 0 && !/\s/.test(text.charAt(start - 1))) start--;
      if (end === start) {
        while (end < text.length && /\s/.test(text.charAt(end))) end++;
        while (end < text.length && !/\s/.test(text.charAt(end))) end++;
      }
    } else {
      while (end < text.length && !/\s/.test(text.charAt(end))) end++;
      while (start > 0 && !/\s/.test(text.charAt(start - 1))) start--;
    }
    if (end <= start) return null;
    var r = document.createRange();
    r.setStart(node, start); r.setEnd(node, end);
    return r;
  }

  var CASE_LETTER, CASE_WORD;
  try {
    CASE_LETTER = new RegExp('\\p{L}', 'u');
    CASE_WORD = new RegExp('[\\p{L}\\p{N}\\p{M}_]', 'u');
  } catch (e) {
    CASE_LETTER = /[A-Za-z\u00C0-\u024F]/;
    CASE_WORD = /[A-Za-z0-9_\u00C0-\u024F]/;
  }
  function isCaseLetter(ch) { return !!ch && CASE_LETTER.test(ch); }
  function isCaseWord(ch) { return !!ch && CASE_WORD.test(ch); }
  function localeCase(ch, locale, upper) {
    try { return upper ? ch.toLocaleUpperCase(locale) : ch.toLocaleLowerCase(locale); }
    catch (e) { return upper ? ch.toUpperCase() : ch.toLowerCase(); }
  }
  function transformWordCase(text, locale, mode) {
    try { return mode === 'upper' ? text.toLocaleUpperCase(locale) : text.toLocaleLowerCase(locale); }
    catch (e) { return mode === 'upper' ? text.toUpperCase() : text.toLowerCase(); }
  }
  // Streams title case across text nodes, so a word split by a bold or link boundary is one word.
  // German keeps the rest of each word as typed, so capitalised nouns stay capitalised.
  function transformTitle(text, state, locale, keepRest) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (isCaseLetter(ch)) {
        if (!state.word) {
          out += localeCase(ch, locale, true);
          state.word = true;
        } else {
          out += keepRest ? ch : localeCase(ch, locale, false);
        }
      } else {
        out += ch;
        state.word = isCaseWord(ch) || ch === "'" || ch === '\u2019';
      }
    }
    return out;
  }
  // Streams sentence case across text nodes; state.cap carries the sentence position.
  function transformSentence(text, state, locale) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var lower = localeCase(text.charAt(i), locale, false);
      for (var j = 0; j < lower.length; j++) {
        var ch = lower.charAt(j);
        if (state.cap && isCaseLetter(ch)) {
          out += localeCase(ch, locale, true);
          state.cap = false;
        } else {
          out += ch;
          if (ch === '.' || ch === '!' || ch === '?' || ch === '\u2026' || ch === '\u3002' || ch === '\uFF01' || ch === '\uFF1F') state.cap = true;
          else if (!/\s/.test(ch)) state.cap = false;
        }
      }
    }
    return out;
  }

  /** Changes the case of the selected text (or the word at the caret). */
  P.setTextCase = function (mode) {
    var modes = { upper: 'upper', lowercase: 'lower', lower: 'lower', title: 'title', sentence: 'sentence' };
    var kind = modes[String(mode || '').toLowerCase()];
    if (!kind) return false;
    if (this.mode === 'code') return false;
    var range = this._currentRange();
    if (!range) return false;
    if (range.collapsed) range = wordRangeAtCaret(this, range);
    if (!range || range.collapsed) return false;
    var nodes = textNodesInRange(range);
    if (!nodes.length) return false;
    var locale = AuroraDocs.contentLocale ? AuroraDocs.contentLocale(this) : 'en';
    var base = locale.split('-')[0];
    var ed = this.editable;
    var state = { cap: true, word: false };
    var block = null;
    this._pushHistory();
    nodes.forEach(function (n) {
      var b = nearestBlock(ed, n);
      if (b !== block) { block = b; state.cap = true; state.word = false; }
      if (kind === 'upper' || kind === 'lower') n.nodeValue = transformWordCase(n.nodeValue, locale, kind);
      else if (kind === 'title') n.nodeValue = transformTitle(n.nodeValue, state, locale, base === 'de');
      else n.nodeValue = transformSentence(n.nodeValue, state, locale);
    });
    var sel = document.createRange();
    sel.setStart(nodes[0], 0);
    sel.setEnd(nodes[nodes.length - 1], nodes[nodes.length - 1].length);
    this._setSelectionRange(sel);
    this.afterEdit();
    return true;
  };

  /* ---------- list style ---------- */

  var NUMBERING_TO_TYPE = {
    decimal: '1', 'lower-alpha': 'a', 'upper-alpha': 'A', 'lower-roman': 'i', 'upper-roman': 'I',
    '1': '1', a: 'a', A: 'A', i: 'i', I: 'I'
  };
  var TYPE_TO_NUMBERING = { '1': 'decimal', a: 'lower-alpha', A: 'upper-alpha', i: 'lower-roman', I: 'upper-roman' };
  var BULLET_STYLES = ['disc', 'circle', 'square', 'none'];

  function numberingType(value) {
    if (value === undefined || value === null) return null;
    var s = String(value);
    if (s === '') return '1';
    if (Object.prototype.hasOwnProperty.call(NUMBERING_TO_TYPE, s)) return NUMBERING_TO_TYPE[s];
    var lower = s.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(NUMBERING_TO_TYPE, lower)) return NUMBERING_TO_TYPE[lower];
    return undefined;
  }

  function selectedLists(ed) {
    var lists = [];
    function addListFrom(node) {
      var n = node;
      while (n && n !== ed.editable) {
        if (n.nodeName === 'UL' || n.nodeName === 'OL') {
          if (lists.indexOf(n) < 0) lists.push(n);
          return;
        }
        n = n.parentNode;
      }
    }
    ed._selectedBlocks().forEach(function (b) {
      if (b.nodeName === 'LI' && listParent(b)) addListFrom(listParent(b));
      else addListFrom(b);
    });
    if (!lists.length) {
      var r = ed._currentRange();
      if (r) addListFrom(r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode);
    }
    return lists;
  }

  /** Current list style at the caret: {tag, start, numbering} or {tag, bullet}. */
  P.getListStyle = function () {
    var list = selectedLists(this)[0];
    if (!list) return null;
    if (list.nodeName === 'OL') {
      var type = list.getAttribute('type') || '1';
      var start = parseInt(list.getAttribute('start') || '1', 10);
      return { tag: 'ol', start: isFinite(start) ? start : 1, numbering: TYPE_TO_NUMBERING[type] || 'decimal' };
    }
    var bullet = String(list.style.getPropertyValue('list-style') || 'disc').trim().split(/\s+/)[0].toLowerCase();
    if (BULLET_STYLES.indexOf(bullet) < 0) bullet = 'disc';
    return { tag: 'ul', bullet: bullet };
  };

  /** Sets list start, numbering type, bullet style or continues numbering from a previous list. */
  P.setListStyle = function (options) {
    var opts = options && typeof options === 'object' ? options : {};
    var has = function (key) { return Object.prototype.hasOwnProperty.call(opts, key); };
    var numbering = has('numbering') ? numberingType(opts.numbering) : null;
    if (has('numbering') && opts.numbering !== '' && opts.numbering != null && numbering === undefined) return false;
    var bullet = has('bullet') && opts.bullet != null ? String(opts.bullet).toLowerCase() : null;
    if (has('bullet') && opts.bullet !== '' && opts.bullet != null && BULLET_STYLES.indexOf(bullet) < 0) return false;
    var start = null;
    if (has('start') && opts.start !== '' && opts.start != null) {
      start = Number(opts.start);
      if (!isFinite(start) || Math.floor(start) !== start || start < -9999 || start > 9999) return false;
    }
    var lists = selectedLists(this);
    if (!lists.length) return false;
    this._pushHistory();
    lists.forEach(function (list) {
      if (list.nodeName === 'OL') {
        if (opts.continue && start === null) {
          var prev = list.previousElementSibling;
          if (prev && prev.nodeName === 'OL') {
            var prevStart = parseInt(prev.getAttribute('start') || '1', 10);
            if (!isFinite(prevStart)) prevStart = 1;
            var count = 0;
            for (var c = prev.firstElementChild; c; c = c.nextElementSibling) if (c.nodeName === 'LI') count++;
            list.setAttribute('start', String(prevStart + count));
            if (!has('numbering') && prev.getAttribute('type')) list.setAttribute('type', prev.getAttribute('type'));
          }
        }
        if (start !== null) {
          if (start === 1) list.removeAttribute('start'); else list.setAttribute('start', String(start));
        }
        if (numbering !== null) {
          if (numbering === '1') list.removeAttribute('type'); else list.setAttribute('type', numbering);
        }
      } else if (bullet !== null) {
        if (!bullet || bullet === 'disc') list.style.removeProperty('list-style');
        else list.style.setProperty('list-style', bullet);
        if (list.getAttribute('style') === '') list.removeAttribute('style');
      }
    });
    this.afterEdit();
    return true;
  };

  /* ---------- paragraph and text spacing ---------- */

  var SPACING_PROPS = {
    lineHeight: 'line-height', letterSpacing: 'letter-spacing', wordSpacing: 'word-spacing',
    marginBefore: 'margin-top', marginAfter: 'margin-bottom', firstLineIndent: 'text-indent'
  };
  var SPACING_LENGTH = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%|pt|cm|mm|in|pc|ex|ch|vw|vh|vmin|vmax)?$/i;

  function cleanSpacing(key, value) {
    var s = String(value == null ? '' : value).trim();
    if (!s) return '';
    if (key === 'lineHeight') {
      if (/^(?:0|(?:\d+(?:\.\d+)?|\.\d+))$/.test(s)) {
        var n = Number(s);
        return n >= 0 && n <= 10 ? s : null;
      }
      return SPACING_LENGTH.test(s) && !/^-/.test(s) ? s : null;
    }
    return SPACING_LENGTH.test(s) ? s : null;
  }

  /** The nearest inline letter/word spacing value at the range start, or ''. */
  function inlineSpacingAt(editable, range, prop) {
    if (!range) return '';
    var node = range.startContainer;
    var el = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (el && el !== editable) {
      if (el.nodeType === 1 && el.style && el.style.getPropertyValue(prop)) return el.style.getPropertyValue(prop);
      el = el.parentNode;
    }
    return '';
  }

  /** Inline spacing values on the selection, then on the first selected block. */
  P.getSpacing = function () {
    var block = this._selectedBlocks()[0];
    var range = this._currentRange() || this._ensureRange();
    var ed = this.editable;
    var out = {};
    Object.keys(SPACING_PROPS).forEach(function (key) {
      var value = '';
      if (key === 'letterSpacing' || key === 'wordSpacing') value = inlineSpacingAt(ed, range, SPACING_PROPS[key]);
      if (!value) value = block ? block.style.getPropertyValue(SPACING_PROPS[key]) : '';
      out[key] = value;
    });
    return out;
  };

  /** Sets line height, letter/word spacing, paragraph margins and first-line indent on the selection. */
  P.setSpacing = function (values) {
    if (!values || typeof values !== 'object') return false;
    var pending = {};
    var invalid = false;
    Object.keys(SPACING_PROPS).forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(values, key)) return;
      var clean = cleanSpacing(key, values[key]);
      if (clean === null) { invalid = true; return; }
      pending[key] = clean;
    });
    if (invalid || !Object.keys(pending).length) return false;
    var range = this._rangeForFormat();
    var selected = !!range && !range.collapsed;
    var inlinePending = {}, blockPending = {};
    Object.keys(pending).forEach(function (key) {
      if (selected && (key === 'letterSpacing' || key === 'wordSpacing')) inlinePending[key] = pending[key];
      else blockPending[key] = pending[key];
    });
    var hasBlock = Object.keys(blockPending).length > 0;
    var blocks = hasBlock ? this._selectedBlocks() : [];
    if (!hasBlock && !selected) return false;
    this._pushHistory();
    var inlineNodes = selected && Object.keys(inlinePending).length ? textNodesInRange(range) : [];
    if (!blocks.length && !inlineNodes.length) return false;
    blocks.forEach(function (block) {
      Object.keys(blockPending).forEach(function (key) {
        if (blockPending[key]) block.style.setProperty(SPACING_PROPS[key], blockPending[key]);
        else block.style.removeProperty(SPACING_PROPS[key]);
      });
      if (block.getAttribute('style') === '') block.removeAttribute('style');
    });
    if (inlineNodes.length) {
      var ed = this.editable;
      Object.keys(inlinePending).forEach(function (key) {
        var prop = SPACING_PROPS[key], value = inlinePending[key];
        var pred = stylePred(prop);
        inlineNodes.forEach(function (n) {
          removeWrapper(n, pred, ed, function (el) {
            el.style.removeProperty(prop);
            return onlyStyleLeft(el);
          });
        });
        if (value) {
          wrapNodes(inlineNodes, function () {
            var s = document.createElement('span');
            s.style.setProperty(prop, value);
            return s;
          });
        }
      });
      var sel = document.createRange();
      sel.setStart(inlineNodes[0], 0);
      sel.setEnd(inlineNodes[inlineNodes.length - 1], inlineNodes[inlineNodes.length - 1].length);
      this._setSelectionRange(sel);
    }
    this.afterEdit();
    return true;
  };

  /** Class name of the block at the caret (first class), or null. */
  P.getBlockClassName = function () {
    var r = this._currentRange();
    if (!r) return null;
    var b = nearestBlock(this.editable, r.startContainer);
    if (!b) return null;
    var c = (b.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0];
    return c || null;
  };

  /** True while the code view is showing. */
  P.isCodeView = function () { return this.mode === 'code'; };

  /* ---------- font helper for the toolbar indicator ---------- */

  /** Returns the computed font-family of the element at the caret (or the editable). */
  P.getFontAtCaret = function () {
    var r = this._currentRange();
    var node = r ? r.startContainer : this.editable;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !this.editable.contains(el)) el = this.editable;
    return {
      element: el.nodeName.toLowerCase(),
      family: window.getComputedStyle(el).fontFamily,
      size: window.getComputedStyle(el).fontSize
    };
  };

  /** Converts a computed colour ("rgb(r, g, b)" or "rgba(...)") to "#rrggbb", or null when transparent. */
  function rgbToHex(c) {
    if (!c) return null;
    var m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,\/]+([\d.]+%?))?/i.exec(c);
    if (!m) return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null;
    if (m[4] !== undefined) {
      var a = m[4].charAt(m[4].length - 1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      if (a === 0) return null;
    }
    return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + parseInt(n, 10).toString(16)).slice(-2); }).join('');
  }
  AuroraDocs.rgbToHex = rgbToHex;

  /** Returns the text and background colours at the caret as "#rrggbb" (null when none is set). */
  P.getColorAtCaret = function () {
    var r = this._currentRange();
    var node = r ? r.startContainer : this.editable;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !this.editable.contains(el)) el = this.editable;
    var cs = window.getComputedStyle(el);
    // Only a background set on the text itself counts; the editor surface is not a highlight.
    var bg = null, node2 = el;
    while (node2 && node2 !== this.editable && node2.nodeType === 1) {
      bg = rgbToHex(window.getComputedStyle(node2).backgroundColor);
      if (bg) break;
      node2 = node2.parentNode;
    }
    return { text: rgbToHex(cs.color) || '#000000', background: bg };
  };

  var WALK_BLOCKS = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;

  /**
   * Walks a subtree for text. Options:
   *   range            only read text inside this DOM Range
   *   skip(el)         true to skip the element and its children
   *   stop(el)         true to stop the whole walk at this element
   *   text(node, a, b) a text node and the slice to read
   *   br(el)           a BR element
   *   block(el, edge)  a block element, 'start' before its children and 'end' after them
   */
  AuroraDocs.walkText = function (root, opts) {
    opts = opts || {};
    var range = opts.range || null;
    var stopped = false;
    function walk(node) {
      if (!node || stopped) return;
      if (node.nodeType === 3) {
        var start = 0;
        var end = node.nodeValue ? node.nodeValue.length : 0;
        if (range) {
          if (typeof range.intersectsNode === 'function' && !range.intersectsNode(node)) return;
          if (node === range.startContainer) start = range.startOffset;
          if (node === range.endContainer) end = range.endOffset;
          if (end <= start) return;
        }
        if (opts.text) opts.text(node, start, end);
        return;
      }
      if (node.nodeType !== 1) return;
      if (node !== root && opts.skip && opts.skip(node)) return;
      var tag = node.nodeName.toUpperCase();
      if (tag === 'BR') { if (opts.br) opts.br(node); return; }
      if (opts.stop && opts.stop(node)) { stopped = true; return; }
      var block = node !== root && WALK_BLOCKS.test(tag);
      if (block && opts.block) opts.block(node, 'start');
      for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
      if (block && opts.block && !stopped) opts.block(node, 'end');
    }
    walk(root);
    return !stopped;
  };

  AuroraDocs.textNodesInRange = textNodesInRange;
  AuroraDocs.textNodesProbe = textNodesProbe;
  AuroraDocs.ZWSP = ZWSP;
})(window.AuroraDocs);


/* ===== aurora-tables.js ===== */
/* AuroraDocs — table editing.
 * Works on a grid model built from the DOM so rowspan/colspan are respected.
 * Operations: insert/delete row and column, merge across, merge down, merge a
 * rectangular selection, split a merged cell, toggle thead / tfoot, delete table.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  // The lite build leaves this file out; the table command, the table dialog and the
  // table context menu check this flag and stay out of the UI when it is not set.
  AuroraDocs.hasTables = true;

  /** Builds a grid: grid[r][c] = cell element (merged cells repeat the same element). */
  function buildGrid(table) {
    var rows = Array.prototype.slice.call(table.rows);
    var grid = [];
    rows.forEach(function (tr, r) {
      grid[r] = grid[r] || [];
      var c = 0;
      Array.prototype.slice.call(tr.cells).forEach(function (cell) {
        while (grid[r][c]) c++;
        var rs = Math.max(1, cell.rowSpan | 0), cs = Math.max(1, cell.colSpan | 0);
        for (var i = 0; i < rs; i++) {
          grid[r + i] = grid[r + i] || [];
          for (var j = 0; j < cs; j++) grid[r + i][c + j] = cell;
        }
        c += cs;
      });
    });
    var width = 0;
    grid.forEach(function (row) { width = Math.max(width, row.length); });
    for (var i = 0; i < grid.length; i++) {
      for (var j = 0; j < width; j++) if (!grid[i][j]) grid[i][j] = null;
    }
    return { grid: grid, rows: rows.length, cols: width };
  }

  function cellPos(table, cell) {
    var g = buildGrid(table).grid;
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
      if (g[r][c] === cell) return { r: r, c: c };
    }
    return null;
  }

  function newCell(sectionTag) {
    var td = document.createElement(sectionTag === 'TH' ? 'th' : 'td');
    td.appendChild(document.createElement('br'));
    return td;
  }

  function tableOf(node, editable) {
    var n = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (n && n !== editable) {
      if (n.nodeName === 'TABLE') return n;
      n = n.parentNode;
    }
    return null;
  }

  function cellOf(node, editable) {
    var n = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (n && n !== editable) {
      if (n.nodeName === 'TD' || n.nodeName === 'TH') return n;
      n = n.parentNode;
    }
    return null;
  }

  function sectionOf(table, name) {
    return Array.prototype.find.call(table.children, function (el) { return el.nodeName === name; }) || null;
  }

  // Returns a rectangle {r1,c1,r2,c2} covering `cells` in the grid.
  function bounding(model, cells) {
    var r1 = Infinity, c1 = Infinity, r2 = -1, c2 = -1;
    var g = model.grid;
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
      if (cells.indexOf(g[r][c]) >= 0) {
        r1 = Math.min(r1, r); c1 = Math.min(c1, c); r2 = Math.max(r2, r); c2 = Math.max(c2, c);
      }
    }
    return { r1: r1, c1: c1, r2: r2, c2: c2 };
  }

  P._tableAt = function () {
    var r = this._currentRange();
    if (!r) return null;
    return tableOf(r.startContainer, this.editable);
  };

  /** Cells selected by a rectangle, or the current cell when there is no selection. */
  P._selectedCells = function () {
    var table = this._tableAt();
    if (!table) return [];
    var sel = window.getSelection();
    var cells = [];
    if (this._cellSelection && this._cellSelection.table === table) return this._cellSelection.cells.slice();
    if (sel && sel.rangeCount) {
      var cell = cellOf(sel.getRangeAt(0).startContainer, this.editable);
      if (cell) cells.push(cell);
    }
    return cells;
  };

  /* ---------- insert ---------- */

  /** Inserts a new table at the caret. opts: {rows, cols, header, footer, caption} */
  P.insertTable = function (opts) {
    opts = opts || {};
    var rows = Math.max(1, Math.min(50, opts.rows | 0 || 3));
    var cols = Math.max(1, Math.min(30, opts.cols | 0 || 3));
    var table = document.createElement('table');
    if (opts.caption) {
      var cap = document.createElement('caption');
      cap.textContent = opts.caption;
      table.appendChild(cap);
    }
    var thead = null, tfoot = null;
    if (opts.header) { thead = document.createElement('thead'); table.appendChild(thead); }
    var tbody = document.createElement('tbody');
    table.appendChild(tbody);
    for (var r = 0; r < rows; r++) {
      var tr = document.createElement('tr');
      for (var c = 0; c < cols; c++) {
        tr.appendChild(newCell(opts.header && r === 0 ? 'TH' : 'TD'));
      }
      if (opts.header && r === 0) thead.appendChild(tr); else tbody.appendChild(tr);
    }
    if (opts.footer) {
      tfoot = document.createElement('tfoot');
      var ft = document.createElement('tr');
      for (var k = 0; k < cols; k++) ft.appendChild(newCell('TD'));
      tfoot.appendChild(ft);
      table.appendChild(tfoot);
    }
    this._pushHistory();
    this.insertNode(table);
    return table;
  };

  /* ---------- rows and columns ---------- */

  P._withTable = function (fn) {
    var table = this._tableAt();
    if (!table) { this.notify(this.t('tableTitle') + ': place the caret in a table first.', 'error'); return false; }
    this._pushHistory();
    fn(table);
    this.afterEdit();
    return true;
  };

  /** Adds a row before or after the current row. */
  P.tableInsertRow = function (where) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell) || { r: 0, c: 0 };
      var model = buildGrid(table);
      var refRow = table.rows[pos.r];
      var tr = document.createElement('tr');
      var sectionName = refRow.parentNode.nodeName === 'THEAD' ? 'TH' : 'TD';
      for (var c = 0; c < model.cols; c++) tr.appendChild(newCell(sectionName === 'TH' ? 'TH' : 'TD'));
      if (where === 'above') refRow.parentNode.insertBefore(tr, refRow);
      else refRow.parentNode.insertBefore(tr, refRow.nextSibling);
    });
  };

  /** Adds a column left or right of the current cell. Merged cells crossing the insertion point widen instead. */
  P.tableInsertColumn = function (where) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell) || { r: 0, c: 0 };
      var model = buildGrid(table);
      var g = model.grid;
      var idx = where === 'left' ? pos.c : pos.c + 1; // grid column the new column occupies
      var widened = [];
      for (var r = 0; r < model.rows; r++) {
        var left = idx > 0 ? g[r][idx - 1] : null;
        var right = idx < model.cols ? g[r][idx] : null;
        if (left && left === right) {
          if (widened.indexOf(left) < 0) { left.colSpan = (left.colSpan | 0 || 1) + 1; widened.push(left); }
          continue;
        }
        var tr = table.rows[r];
        if (!tr) continue;
        var fresh = newCell(tr.parentNode.nodeName === 'THEAD' ? 'TH' : 'TD');
        var anchor = null;
        for (var i = 0; i < tr.cells.length && !anchor; i++) {
          if (g[r].indexOf(tr.cells[i]) >= idx) anchor = tr.cells[i];
        }
        tr.insertBefore(fresh, anchor);
      }
    });
  };

  /** Deletes the row containing the caret. Cells that span into the next row are moved down. */
  P.tableDeleteRow = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell);
      if (!pos) return;
      var model = buildGrid(table);
      var g = model.grid;
      var tr = table.rows[pos.r];
      var nextTr = table.rows[pos.r + 1];
      var cells = Array.prototype.slice.call(tr.cells);
      cells.forEach(function (td) {
        var span = td.rowSpan | 0 || 1;
        if (span > 1 && nextTr) {
          // move the cell into the next row, keeping its column order
          var startCol = g[pos.r].indexOf(td);
          td.rowSpan = span - 1;
          var anchor = null;
          for (var i = 0; i < nextTr.cells.length && !anchor; i++) {
            if (g[pos.r + 1].indexOf(nextTr.cells[i]) > startCol) anchor = nextTr.cells[i];
          }
          nextTr.insertBefore(td, anchor);
        }
      });
      tr.parentNode.removeChild(tr);
      ['THEAD', 'TBODY', 'TFOOT'].forEach(function (n) {
        var sec = sectionOf(table, n);
        if (sec && !sec.rows.length) table.removeChild(sec);
      });
      if (!table.rows.length) table.parentNode.removeChild(table);
    });
  };

  /** Deletes the column containing the caret. */
  P.tableDeleteColumn = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var model = buildGrid(table);
      var pos = cellPos(table, cell);
      if (!pos) return;
      var seen = [];
      for (var r = 0; r < model.rows; r++) {
        var td = model.grid[r][pos.c];
        if (td && seen.indexOf(td) < 0) seen.push(td);
      }
      seen.forEach(function (td) {
        if (td.colSpan > 1) td.colSpan = td.colSpan - 1;
        else if (td.parentNode) td.parentNode.removeChild(td);
      });
      if (!table.rows[0] || !table.rows[0].cells.length) table.parentNode && table.parentNode.removeChild(table);
    });
  };

  P.tableDelete = function () {
    return this._withTable(function (table) { table.parentNode.removeChild(table); });
  };

  /* ---------- merge and split ---------- */

  /** Merges cells in a rectangle into the top-left cell. Content joins with <br>. */
  function mergeRect(table, rect) {
    var model = buildGrid(table);
    var g = model.grid;
    var keep = g[rect.r1][rect.c1];
    var seen = [];
    var dropped = [];
    for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
      var td = g[r][c];
      if (td && seen.indexOf(td) < 0) seen.push(td);
    }
    seen.forEach(function (td) {
      if (td === keep) return;
      if (td.textContent.trim() || td.querySelector('img,video,audio,figure')) {
        if (keep.childNodes.length && !(keep.childNodes.length === 1 && keep.firstChild.nodeName === 'BR')) keep.appendChild(document.createElement('br'));
        while (td.firstChild) {
          if (td.firstChild.nodeName === 'BR' && !td.firstChild.nextSibling) { td.removeChild(td.firstChild); break; }
          keep.appendChild(td.firstChild);
        }
      }
      dropped.push(td);
    });
    // a leftover <br> placeholder in the kept cell is removed when real content exists
    if (keep.textContent.trim() && keep.firstChild && keep.firstChild.nodeName === 'BR') keep.removeChild(keep.firstChild);
    keep.colSpan = rect.c2 - rect.c1 + 1;
    keep.rowSpan = rect.r2 - rect.r1 + 1;
    if (keep.colSpan === 1) keep.removeAttribute('colspan');
    if (keep.rowSpan === 1) keep.removeAttribute('rowspan');
    dropped.forEach(function (td) { if (td.parentNode) td.parentNode.removeChild(td); });
    return keep;
  }

  /** Merges the rectangle covering the selected cells (or two adjacent cells in one direction). */
  P.tableMerge = function (direction) {
    var self = this;
    return this._withTable(function (table) {
      var cells = self._selectedCells();
      var model = buildGrid(table);
      var rect;
      if (direction === 'selection' || direction === undefined) {
        if (cells.length < 2) { self.notify('Select two or more cells to merge.', 'error'); return; }
        rect = bounding(model, cells);
      } else {
        var cell = cells[0] || cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
        var pos = cellPos(table, cell);
        if (!pos) return;
        var span = model.grid[pos.r][pos.c];
        rect = { r1: pos.r, c1: pos.c, r2: pos.r + (span.rowSpan | 0 || 1) - 1, c2: pos.c + (span.colSpan | 0 || 1) - 1 };
        if (direction === 'right') {
          var right = pos.c + (span.colSpan | 0 || 1);
          if (right >= model.cols) { self.notify('No cell to the right.', 'error'); return; }
          rect.c2 = (model.grid[pos.r][right] && model.grid[pos.r][right].colSpan | 0 || 1) + right - 1;
        } else if (direction === 'down') {
          var below = pos.r + (span.rowSpan | 0 || 1);
          if (below >= model.rows) { self.notify('No cell below.', 'error'); return; }
          rect.r2 = below + (model.grid[below][pos.c] && model.grid[below][pos.c].rowSpan | 0 || 1) - 1;
        }
      }
      // Expand the rectangle so no merged cell is split.
      var changed = true;
      while (changed) {
        changed = false;
        for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
          var td = model.grid[r][c];
          if (!td) continue;
          var tr1 = cellPos(table, td);
          var r2 = tr1.r + (td.rowSpan | 0 || 1) - 1, c2 = tr1.c + (td.colSpan | 0 || 1) - 1;
          if (tr1.r < rect.r1) { rect.r1 = tr1.r; changed = true; }
          if (tr1.c < rect.c1) { rect.c1 = tr1.c; changed = true; }
          if (r2 > rect.r2) { rect.r2 = r2; changed = true; }
          if (c2 > rect.c2) { rect.c2 = c2; changed = true; }
        }
      }
      var keep = mergeRect(table, rect);
      self._cellSelection = null;
      var rr = document.createRange();
      rr.selectNodeContents(keep);
      rr.collapse(true);
      self._setSelectionRange(rr);
    });
  };

  /** Splits a merged cell back to 1x1 (leaves the extra cells empty). */
  P.tableSplit = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      if (!cell || (cell.colSpan <= 1 && cell.rowSpan <= 1)) { self.notify('This cell is not merged.', 'error'); return; }
      var pos = cellPos(table, cell);
      var rs = cell.rowSpan | 0 || 1, cs = cell.colSpan | 0 || 1;
      cell.removeAttribute('rowspan');
      cell.removeAttribute('colspan');
      var model = buildGrid(table);
      for (var r = pos.r; r < pos.r + rs; r++) {
        for (var c = pos.c; c < pos.c + cs; c++) {
          if (r === pos.r && c === pos.c) continue;
          var tr = table.rows[r];
          if (!tr) continue;
          // find the insertion point: the first cell starting after column c in row r
          var anchor = null;
          var fresh = newCell(cell.nodeName);
          Array.prototype.forEach.call(tr.cells, function (td) {
            if (anchor) return;
            var start = -1;
            for (var cc = 0; cc < model.cols; cc++) if (model.grid[r][cc] === td) { start = cc; break; }
            if (start > c) anchor = td;
          });
          tr.insertBefore(fresh, anchor);
        }
      }
    });
  };

  /** Toggles a row (default first row) into thead / tfoot. */
  P.tableToggleSection = function (section) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var tr = cell && cell.parentNode;
      if (!tr) return;
      var current = tr.parentNode;
      var name = section === 'thead' ? 'THEAD' : 'TFOOT';
      if (current.nodeName === name) {
        var body = sectionOf(table, 'TBODY') || table.insertBefore(document.createElement('tbody'), sectionOf(table, 'TFOOT'));
        body.insertBefore(tr, body.firstChild);
        if (!current.rows.length) table.removeChild(current);
        return;
      }
      var target = sectionOf(table, name) || document.createElement(name.toLowerCase());
      if (name === 'THEAD') table.insertBefore(target, table.firstChild);
      else table.appendChild(target);
      target.appendChild(tr);
      var cellsInRow = tr.cells;
      for (var i = 0; i < cellsInRow.length; i++) {
        var td = cellsInRow[i];
        if (name === 'THEAD' && td.nodeName === 'TD') td = swapCellTag(td, 'th');
        else if (name === 'TFOOT' && td.nodeName === 'TH') td = swapCellTag(td, 'td');
        cellsInRow[i] = td;
      }
      if (!current.rows.length) table.removeChild(current);
    });
  };

  function swapCellTag(td, tag) {
    var el = document.createElement(tag);
    Array.prototype.slice.call(td.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
    while (td.firstChild) el.appendChild(td.firstChild);
    td.parentNode.replaceChild(el, td);
    return el;
  }

  /** Commands shown in the contextual Table ribbon tab. They stay out of Home and the flat bar. */
  P._registerTableCommands = function () {
    var self = this;
    var run = function (fn, arg) {
      return function (ed) { fn.call(ed, arg); };
    };
    var defs = [
      { name: 'tableRowAbove', group: 'tableRows', label: 'insertRowAbove', icon: 'table-row-above', contextual: 'table', ribbonOrder: 10, run: run(this.tableInsertRow, 'above') },
      { name: 'tableRowBelow', group: 'tableRows', label: 'insertRowBelow', icon: 'table-row-below', contextual: 'table', ribbonOrder: 20, run: run(this.tableInsertRow, 'below') },
      { name: 'tableColLeft', group: 'tableRows', label: 'insertColLeft', icon: 'table-col-left', contextual: 'table', ribbonOrder: 30, run: run(this.tableInsertColumn, 'left') },
      { name: 'tableColRight', group: 'tableRows', label: 'insertColRight', icon: 'table-col-right', contextual: 'table', ribbonOrder: 40, run: run(this.tableInsertColumn, 'right') },
      { name: 'tableRowDelete', group: 'tableRows', label: 'deleteRow', icon: 'table-row-delete', contextual: 'table', ribbonOrder: 50, run: run(this.tableDeleteRow) },
      { name: 'tableColDelete', group: 'tableRows', label: 'deleteCol', icon: 'table-col-delete', contextual: 'table', ribbonOrder: 60, run: run(this.tableDeleteColumn) },
      { name: 'tableMergeRight', group: 'tableCells', label: 'mergeRight', icon: 'table-merge-right', contextual: 'table', ribbonOrder: 70, run: run(this.tableMerge, 'right') },
      { name: 'tableMergeDown', group: 'tableCells', label: 'mergeDown', icon: 'table-merge-down', contextual: 'table', ribbonOrder: 80, run: run(this.tableMerge, 'down') },
      { name: 'tableMergeSelection', group: 'tableCells', label: 'mergeSelection', icon: 'table-merge', contextual: 'table', ribbonOrder: 90, run: run(this.tableMerge, 'selection') },
      { name: 'tableSplitCell', group: 'tableCells', label: 'splitCell', icon: 'table-split', contextual: 'table', ribbonOrder: 100, run: run(this.tableSplit) },
      { name: 'tableHeaderRow', group: 'tableData', label: 'toggleHead', icon: 'table-header', contextual: 'table', ribbonOrder: 110, run: run(this.tableToggleSection, 'thead') },
      { name: 'tableCaption', group: 'tableData', label: 'tableCaption', icon: 'table-caption', contextual: 'table', ribbonOrder: 120,
        popover: function (ed) {
          var table = ed._tableAt();
          var input = AuroraDocs.make('input', { type: 'text', value: table && table.caption ? table.caption.textContent : '',
            placeholder: ed.t('tableCaptionPlaceholder'), 'aria-label': ed.t('tableCaption') });
          var apply = AuroraDocs.make('button', { type: 'button', text: ed.t('apply') });
          apply.addEventListener('click', function () {
            ed._closePopover(); ed.tableSetCaption(input.value);
          });
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply.click(); } });
          return AuroraDocs.make('div', { class: 'aurora-ribbon-form' }, [input, apply]);
        } },
      { name: 'tableScope', group: 'tableData', label: 'tableScope', icon: 'table-scope', contextual: 'table', ribbonOrder: 130,
        popover: function (ed) { return ed._tableScopePopover(); } },
      { name: 'tableSortAsc', group: 'tableData', label: 'sortAscending', icon: 'indent', contextual: 'table', ribbonOrder: 135,
        run: run(this.tableSort, 'asc') },
      { name: 'tableSortDesc', group: 'tableData', label: 'sortDescending', icon: 'outdent', contextual: 'table', ribbonOrder: 136,
        run: run(this.tableSort, 'desc') },
      { name: 'tableDeleteTable', group: 'tableData', label: 'deleteTable', icon: 'table-delete', contextual: 'table', ribbonOrder: 140, run: run(this.tableDelete) }
    ];
    defs.forEach(function (def) {
      if (self.features[def.name] === false) return;
      self.commands.set(def.name, Object.assign({ type: 'button', handlesCode: false }, def));
    });
  };

  /** A table caption, or null, through a small accessible form. */
  P.tableSetCaption = function (text) {
    var value = String(text == null ? '' : text).trim();
    return this._withTable(function (table) {
      var cap = table.querySelector(':scope > caption');
      if (!value) { if (cap) table.removeChild(cap); return; }
      if (!cap) { cap = document.createElement('caption'); table.insertBefore(cap, table.firstChild); }
      cap.textContent = value;
    });
  };

  /** Scope for the current header cell; converting a body cell to a header when a scope is chosen. */
  P.tableSetScope = function (scope) {
    var self = this;
    return this._withTable(function () {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      if (!cell) return;
      if (scope && cell.nodeName !== 'TH') cell = swapCellTag(cell, 'th');
      if (scope) cell.setAttribute('scope', scope); else cell.removeAttribute('scope');
      var r = document.createRange(); r.selectNodeContents(cell); r.collapse(true); self._setSelectionRange(r);
    });
  };

  P._tableScopePopover = function () {
    var ed = this;
    var table = this._tableAt();
    var cell = table && window.getSelection().rangeCount ? cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable) : null;
    var current = cell && cell.getAttribute('scope') || '';
    var items = [
      { label: ed.t('tableScopeAuto'), value: '', checked: !current },
      { label: ed.t('tableScopeCol'), value: 'col', checked: current === 'col' },
      { label: ed.t('tableScopeRow'), value: 'row', checked: current === 'row' },
      { label: ed.t('tableScopeBoth'), value: 'both', checked: current === 'both' }
    ];
    return ed._listPopover(items, function (value) { ed.tableSetScope(value); });
  };

  /** Moves between cells with Alt+Arrow keys and announces the new row and column. */
  P._tableMoveCell = function (key) {
    var table = this._tableAt();
    if (!table) return false;
    var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable);
    if (!cell) return false;
    var model = buildGrid(table);
    var pos = cellPos(table, cell);
    if (!pos) return false;
    var next = null;
    if (key === 'ArrowLeft' && pos.c > 0) next = model.grid[pos.r][pos.c - 1];
    else if (key === 'ArrowRight' && pos.c < model.cols - 1) next = model.grid[pos.r][pos.c + 1];
    else if (key === 'ArrowUp' && pos.r > 0) next = model.grid[pos.r - 1][pos.c];
    else if (key === 'ArrowDown' && pos.r < model.rows - 1) next = model.grid[pos.r + 1][pos.c];
    if (!next) return false;
    var target = cellPos(table, next);
    var r = document.createRange();
    r.selectNodeContents(next); r.collapse(true);
    this._setSelectionRange(r);
    if (target) this.notify(this.t('cellPosition').replace('{row}', target.r + 1).replace('{col}', target.c + 1));
    return true;
  };

  function sortNumber(text) {
    var s = String(text || '').replace(/\u00A0/g, ' ').trim();
    if (!s) return null;
    var negative = /^\(.*\)$/.test(s);
    if (negative) s = s.slice(1, -1).trim();
    var percent = /%$/.test(s);
    if (percent) s = s.slice(0, -1).trim();
    s = s.replace(/[,\s]/g, '');
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    return negative ? -n : n;
  }

  /**
   * Sorts body rows by the current column (or `columnIndex`). Keeps captions, thead and tfoot.
   * Merged tables are refused instead of being rearranged incorrectly.
   */
  P.tableSort = function (direction, columnIndex) {
    var dir = direction === 'desc' ? 'desc' : direction === 'asc' ? 'asc' : null;
    if (!dir) return false;
    var table = this._tableAt();
    if (!table) return false;
    if (Array.prototype.some.call(table.querySelectorAll('td,th'), function (c) { return c.colSpan > 1 || c.rowSpan > 1; })) {
      this.notify(this.t('tableSortMerged'), 'warning');
      return false;
    }
    var col = columnIndex;
    var activeCell = null;
    var range = this._currentRange();
    if (range) activeCell = cellOf(range.startContainer, this.editable);
    if (col === undefined || col === null) {
      if (!activeCell) return false;
      var pos = cellPos(table, activeCell);
      if (!pos) return false;
      col = pos.c;
    }
    if (!(col >= 0)) return false;
    var plans = [];
    Array.prototype.forEach.call(table.tBodies, function (tbody) {
      var rows = Array.prototype.slice.call(tbody.rows || tbody.querySelectorAll(':scope > tr'));
      if (!rows.length) return;
      if (!table.tHead && rows.length > 1 && Array.prototype.every.call(rows[0].cells, function (c) { return c.nodeName === 'TH'; })) {
        rows = rows.slice(1);
      }
      if (rows.length < 2) return;
      var keyed = rows.map(function (row, index) {
        var c = row.cells[col];
        var text = c ? String(c.textContent || '').replace(/\s+/g, ' ').trim() : '';
        return { row: row, index: index, text: text, num: sortNumber(text) };
      });
      var allNumeric = keyed.every(function (k) { return k.num !== null; });
      keyed.sort(function (a, b) {
        var aEmpty = a.text === '', bEmpty = b.text === '';
        if (aEmpty || bEmpty) return aEmpty && bEmpty ? a.index - b.index : aEmpty ? 1 : -1;
        var cmp = allNumeric ? a.num - b.num : a.text.localeCompare(b.text, undefined, { numeric: true, sensitivity: 'base' });
        if (dir === 'desc') cmp = -cmp;
        return cmp || a.index - b.index;
      });
      var ordered = keyed.map(function (k) { return k.row; });
      var same = ordered.every(function (row, i) { return row === rows[i]; });
      if (!same) plans.push({ tbody: tbody, rows: ordered });
    });
    if (!plans.length) return false;
    this._pushHistory();
    plans.forEach(function (plan) {
      plan.rows.forEach(function (row) { plan.tbody.appendChild(row); });
    });
    // Moving a row can drop the browser selection; keep the caret on the same cell so a second
    // sort (for example ascending then descending) still knows the column.
    if (activeCell && this.editable.contains(activeCell)) {
      var caret = document.createRange();
      caret.selectNodeContents(activeCell);
      caret.collapse(true);
      this._setSelectionRange(caret);
    }
    this.afterEdit();
    return true;
  };

  /** State for the context menu: which section the current row belongs to. */
  P._tableState = function () {
    var table = this._tableAt();
    if (!table) return null;
    var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable);
    var sec = cell && cell.parentNode && cell.parentNode.parentNode ? cell.parentNode.parentNode.nodeName : null;
    return {
      table: table,
      inThead: sec === 'THEAD',
      inTfoot: sec === 'TFOOT',
      hasThead: !!sectionOf(table, 'THEAD'),
      hasTfoot: !!sectionOf(table, 'TFOOT'),
      hasMerged: Array.prototype.some.call(table.querySelectorAll('td,th'), function (c) { return c.colSpan > 1 || c.rowSpan > 1; })
    };
  };

  /** Used by the editor when the user drags across cells: remember the rectangle. */
  P._onCellMouseDown = function (e) {
    var cell = cellOf(e.target, this.editable);
    if (!cell) { this._cellSelection = null; return; }
    var table = tableOf(cell, this.editable);
    var self = this;
    var start = cell;
    var move = function (ev) {
      var over = cellOf(document.elementFromPoint(ev.clientX, ev.clientY), self.editable);
      if (!over || tableOf(over, self.editable) !== table) return;
      var model = buildGrid(table);
      var a = cellPos(table, start), b = cellPos(table, over);
      if (!a || !b) return;
      var rect = { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
      var cells = [];
      for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
        if (model.grid[r][c] && cells.indexOf(model.grid[r][c]) < 0) cells.push(model.grid[r][c]);
      }
      self._cellSelection = { table: table, cells: cells };
      cells.forEach(function (td) { td.setAttribute('data-aurora-selected', ''); });
    };
    var up = function () {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      self.editable.querySelectorAll('[data-aurora-selected]').forEach(function (td) { td.removeAttribute('data-aurora-selected'); });
      if (self._cellSelection && self._cellSelection.cells.length > 1) {
        self.editable.querySelectorAll('td,th').forEach(function () {});
        self._cellSelection.cells.forEach(function (td) { td.setAttribute('data-aurora-selected', ''); });
      }
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  AuroraDocs.tableGrid = buildGrid;
})(window.AuroraDocs);


/* ===== aurora-col-resize.js ===== */
/* AuroraDocs — table column widths.
 * Drag the right edge of a column in the header row to resize it, or focus the handle and use
 * Left/Right (Shift for 1 px) as the keyboard alternative to dragging. The width is stored
 * on a <col style="width:…"> inside a <colgroup>, so it is saved with the content and
 * survives sanitising. The handles are not part of the content: they are removed before
 * getHTML() and are never saved.
 *
 * The handles are 24 px targets with role="separator", an accessible name and aria-valuenow, so
 * pointer, keyboard and screen-reader users can all resize a column.
 *
 * Public: tableSetColumnWidth(index, px) on the editor, applying to the table at the caret.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var MIN_WIDTH = 40;      // px: a column never shrinks below this
  var HANDLE_CLASS = 'aurora-col-handle';

  /** Number of grid columns in a table, counting colspan and rowspan (the model's width). */
  function gridColumns(table) {
    var model = tableModel(table);
    if (model && model.cols) return model.cols;
    var n = 0;
    Array.prototype.forEach.call(table.rows[0] ? table.rows[0].cells : [], function (c) { n += Math.max(1, c.colSpan | 0); });
    return n;
  }

  /** The table model, when the table module is loaded; null in the lite build. */
  function tableModel(table) {
    return AuroraDocs.tableGrid ? AuroraDocs.tableGrid(table) : null;
  }

  /** One <col> per grid column, no more and no fewer. */
  function syncCols(group, cols) {
    while (group.children.length < cols) group.appendChild(document.createElement('col'));
    while (group.children.length > cols) group.removeChild(group.lastChild);
  }

  /** Returns the colgroup of a table, creating one as the first child if it has none. */
  function colgroupOf(table, cols) {
    var group = table.querySelector(':scope > colgroup');
    if (!group) {
      group = document.createElement('colgroup');
      table.insertBefore(group, table.firstChild);
    }
    syncCols(group, cols);
    return group;
  }

  /** Sets the width of one column. Width 0 or less clears the explicit width. */
  function setWidth(table, index, px) {
    var cols = Math.max(1, gridColumns(table));
    var group = colgroupOf(table, cols);
    var col = group.children[index];
    if (!col) return;
    if (px <= 0) { col.style.removeProperty('width'); return; }
    // Measure every column once, before anything changes, and pin each one to that width.
    // Then only the dragged column moves: the others keep the size they had.
    var widths = [];
    for (var i = 0; i < cols; i++) widths.push(columnWidth(table, i));
    for (var k = 0; k < cols; k++) {
      if (group.children[k].style.width) continue;
      if (widths[k] > 0) group.children[k].style.width = Math.round(widths[k]) + 'px';
    }
    col.style.width = Math.max(MIN_WIDTH, Math.round(px)) + 'px';
    // A fixed layout with the table as wide as its columns keeps each column at its width.
    table.style.tableLayout = 'fixed';
    var total = 0;
    for (var j = 0; j < cols; j++) total += parseFloat(group.children[j].style.width) || 0;
    if (total > 0) table.style.width = Math.round(total) + 'px';
  }

  /**
   * Width of one grid column, measured from a cell that spans only that column. With `merged`,
   * a merged cell's full width is used when no single-column cell exists (the drag start case).
   */
  function columnWidth(table, index, merged) {
    var model = tableModel(table);
    if (model && model.grid) {
      for (var r = 0; r < model.grid.length; r++) {
        var cell = model.grid[r][index];
        if (cell && (cell.colSpan | 0 || 1) === 1) return cell.getBoundingClientRect().width;
      }
      var first = merged && model.grid[0] && model.grid[0][index];
      return first ? first.getBoundingClientRect().width : 0;
    }
    var row = table.rows[table.rows.length > 1 ? 1 : 0];
    return row && row.cells[index] ? row.cells[index].getBoundingClientRect().width : 0;
  }

  /** Index of the column whose right edge the handle sits on: the last column a cell covers. */
  function columnIndex(cell) {
    var idx = 0;
    var sib = cell.previousElementSibling;
    while (sib) { idx += Math.max(1, sib.colSpan | 0); sib = sib.previousElementSibling; }
    return idx + Math.max(1, cell.colSpan | 0) - 1;
  }

  /** Largest width the column at index can take without squeezing the other columns. */
  function columnRoom(editor, table, index) {
    var cells = table.rows[0] ? table.rows[0].cells : [];
    var total = 0;
    for (var i = 0; i < cells.length; i++) total += Math.max(1, cells[i].colSpan | 0);
    var others = Math.max(0, total - 1);
    return Math.max(MIN_WIDTH, editor.editable.clientWidth - 24 - others * MIN_WIDTH);
  }

  /** Adds a handle on the right edge of each header cell in the first row. */
  function addHandles(editor) {
    removeHandles(editor);
    editor.editable.querySelectorAll('table').forEach(function (table) {
      var firstRow = table.rows[0];
      if (!firstRow) return;
      Array.prototype.forEach.call(firstRow.cells, function (cell) {
        // A handle needs the table's position, so tables are positioned relative to the editor.
        var handle = document.createElement('div');
        handle.className = HANDLE_CLASS;
        handle.setAttribute('contenteditable', 'false');
        // A focusable separator: arrow keys resize, and a screen reader gets the column width.
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'vertical');
        handle.setAttribute('tabindex', '0');
        handle.setAttribute('aria-label', editor.t('resizeColumn'));
        handle.setAttribute('aria-valuemin', String(MIN_WIDTH));
        handle._cell = cell;
        handle._table = table;
        handle._editor = editor;
        placeHandle(handle, cell, table);
        handle.addEventListener('keydown', function (e) { onHandleKey(e, handle); });
        table.appendChild(handle);
      });
    });
  }

  /** Positions a handle on the right edge of its cell, relative to the table's box. */
  function placeHandle(handle, cell, table) {
    var tr = table.getBoundingClientRect();
    var cr = cell.getBoundingClientRect();
    // The handle is 24 px wide with its visible line centred on the cell edge.
    handle.style.left = (cr.right - tr.left - 12) + 'px';
    handle.style.top = '0px';
    handle.style.height = tr.height + 'px';
    var index = columnIndex(cell);
    var width = Math.round(columnWidth(table, index));
    if (width > 0) handle.setAttribute('aria-valuenow', String(width));
    if (handle._editor) {
      handle.setAttribute('aria-valuemax', String(Math.round(columnRoom(handle._editor, table, index))));
    }
  }

  /** Arrow keys resize the focused column: 10 px, or 1 px with Shift. */
  function onHandleKey(e, handle) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var table = handle._table, cell = handle._cell, editor = handle._editor;
    if (!table || !cell || !editor || !editor.editable.contains(table)) return;
    e.preventDefault();
    e.stopPropagation();
    var index = columnIndex(cell);
    var before = columnWidth(table, index, true);
    if (!(before > 0)) return;
    var step = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 10);
    var room = columnRoom(editor, table, index);
    var want = Math.max(MIN_WIDTH, Math.min(room, Math.round(before) + step));
    if (want === Math.round(before)) return;
    setWidth(table, index, want);
    editor.afterEdit();
    // afterEdit emits 'change', which rebuilds the handles; focus the rebuilt handle for the
    // same cell so keyboard resizing continues. Match the cell first, then the table and column.
    var next = null;
    editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
      if (h._cell === cell) next = h;
    });
    if (!next) {
      editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
        if (!next && h._table === table && columnIndex(h._cell) === index) next = h;
      });
    }
    if (next) next.focus();
  }

  function removeHandles(editor) {
    editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) { h.remove(); });
  }

  P._initColumnResize = function () {
    var self = this;
    var drag = null;

    // A mousedown on a handle starts a resize and stops the table's cell selection from starting.
    this.editable.addEventListener('mousedown', function (e) {
      var handle = e.target.closest && e.target.closest('.' + HANDLE_CLASS);
      if (!handle) return;
      e.preventDefault();
      e.stopPropagation();
      var cell = handle._cell;
      var index = columnIndex(cell);
      drag = { handle: handle, table: handle._table, index: index, startX: e.clientX, startW: columnWidth(handle._table, index, true) };
      document.body.style.cursor = 'col-resize';
    }, true);

    document.addEventListener('mousemove', function (e) {
      if (!drag) return;
      var want = drag.startW + (e.clientX - drag.startX);
      // Leave room for the other columns: the table cannot grow past the editor's width,
      // so a column never squeezes the rest below the minimum.
      var others = drag.table.rows[0] ? drag.table.rows[0].cells.length - 1 : 0;
      var room = Math.max(MIN_WIDTH, self.editable.clientWidth - 24 - others * MIN_WIDTH);
      setWidth(drag.table, drag.index, Math.min(want, room));
      // Widening a column moves every edge to its right, so move all of this table's handles
      // with the drag. They are rebuilt on mouseup as well, which keeps them correct after a drop.
      drag.table.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
        if (h._cell) placeHandle(h, h._cell, drag.table);
      });
    });

    document.addEventListener('mouseup', function () {
      if (!drag) return;
      var table = drag.table;
      drag = null;
      document.body.style.cursor = '';
      self.afterEdit();
    });

    // Keep the handles in place when the content or the window changes, and keep each
    // table's <col> count in step with its columns after an insert or delete.
    var refresh = function () {
      self.editable.querySelectorAll('table').forEach(function (table) {
        var cols = gridColumns(table);
        var group = table.querySelector(':scope > colgroup');
        if (group && cols > 0) syncCols(group, cols);
      });
      addHandles(self);
    };
    this.on('change', refresh);
    window.addEventListener('resize', refresh);
    // The window listener outlives the editor, so it is removed when the editor is destroyed.
    this.on('destroy', function () { window.removeEventListener('resize', refresh); });
    addHandles(this);
  };

  /** Sets a column's width on the table at the caret. index is 0-based; px 0 clears it. */
  P.tableSetColumnWidth = function (index, px) {
    var self = this;
    return this._withTable(function (table) {
      setWidth(table, index, px);
      addHandles(self);
    });
  };

  /** Rebuilds the handles for every table in the editable. Call after the content is replaced. */
  P._refreshColumnHandles = function () { addHandles(this); };

  AuroraDocs.colResizeHandleClass = HANDLE_CLASS;
})(window.AuroraDocs);


/* ===== aurora-search.js ===== */
/* AuroraDocs — built-in find and replace.
 *
 * The bar lives in the full-width status slot, so it never takes the room that notices need.
 * Matches are painted with the CSS Custom Highlight API (CSS.highlights), so the DOM is never
 * modified; a browser without the API still finds matches and moves the caret to them.
 *
 * Option:
 *   search: { enabled: true }   set false to start with the button and both shortcuts off
 *
 * Public methods:
 *   openSearch(needle?, caseSensitive?)  open the bar, optionally with a search already run
 *   closeSearch()                        close the bar and clear the highlights
 *   searchEnabled(), setSearchEnabled(on)
 *   searchCount()                        the number of matches in the bar
 *
 * Shortcut: Mod+F opens find, Mod+H opens it with the replace field focused.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  // Highlight names are document-wide, and the ::highlight() rules must live in the stylesheet (a
  // <style> element breaks a strict `style-src 'self'` policy), so the names come from a fixed pool
  // matched by the rules in css/auroradocs.css. A slot is claimed when an editor builds its search
  // UI and released when it is destroyed, so two live editors never share names even after a page
  // has created and destroyed many of them.
  var HIGHLIGHT_SLOTS = 32;
  var slotUse = [];
  var warnedSlots = false;

  function takeSlot() {
    for (var i = 0; i < HIGHLIGHT_SLOTS; i++) {
      if (!slotUse[i]) { slotUse[i] = true; return i + 1; }
    }
    if (!warnedSlots) {
      warnedSlots = true;
      console.warn('AuroraDocs: more than ' + HIGHLIGHT_SLOTS + ' editors are open; search highlights may overlap.');
    }
    return 0;                       // no free slot: the uid fallback may collide with another editor
  }

  function releaseSlot(slot) {
    if (slot > 0) slotUse[slot - 1] = false;
  }

  function textWalk(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (p && p.nodeName === 'SCRIPT') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = w.nextNode())) nodes.push(n);
    return nodes;
  }

  var REGEX_MAX_PATTERN = 500;
  var REGEX_MAX_TEXT = 1000000;
  var REGEX_MAX_STEPS = 200000;
  var REGEX_MAX_MS = 1000;
  var MAX_MATCHES = 10000;
  var WORD_CHAR;
  try { WORD_CHAR = new RegExp('[\\p{L}\\p{N}\\p{M}_]', 'u'); }
  catch (err) { WORD_CHAR = /[A-Za-z0-9_\u00C0-\u024F]/; }
  function isWordChar(ch) { return !!ch && WORD_CHAR.test(ch); }

  // A group that repeats and itself contains a repeat or an alternation can backtrack without
  // bound on a non-matching string, so such a pattern is refused before it can freeze the page.
  function unsafeRegex(pattern) {
    var stack = [];
    for (var i = 0; i < pattern.length; i++) {
      var ch = pattern.charAt(i);
      if (ch === '\\') { i++; continue; }
      if (ch === '[') {
        i++;
        while (i < pattern.length && pattern.charAt(i) !== ']') { if (pattern.charAt(i) === '\\') i++; i++; }
        continue;
      }
      if (ch === '(') { stack.push({ inner: false }); continue; }
      if (ch === ')') {
        var group = stack.pop();
        if (!group) continue;
        var next = pattern.charAt(i + 1);
        var repeats = next === '*' || next === '+' || next === '{';
        if (repeats && group.inner) return true;
        if (stack.length && (repeats || next === '?')) stack[stack.length - 1].inner = true;
        continue;
      }
      if (stack.length && (ch === '*' || ch === '+' || ch === '{' || ch === '|')) {
        stack[stack.length - 1].inner = true;
      }
    }
    return false;
  }

  /** Expands $1, $&, $$, $<name>, $` and $' the way String.replace does for a regex match. */
  function expandReplacement(template, match) {
    var text = String(template == null ? '' : template);
    var input = match.input || '';
    var groups = match.length - 1;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch !== '$' || i === text.length - 1) { out += ch; continue; }
      var next = text.charAt(i + 1);
      if (next === '$') { out += '$'; i++; continue; }
      if (next === '&') { out += match[0]; i++; continue; }
      if (next === '`') { out += input.slice(0, match.index); i++; continue; }
      if (next === "'") { out += input.slice(match.index + match[0].length); i++; continue; }
      if (next === '<') {
        if (match.groups) {
          var close = text.indexOf('>', i + 2);
          if (close !== -1) {
            var name = text.slice(i + 2, close);
            if (Object.prototype.hasOwnProperty.call(match.groups, name)) {
              out += match.groups[name] == null ? '' : match.groups[name];
              i = close;
              continue;
            }
          }
        }
        out += ch; continue;
      }
      if (next >= '0' && next <= '9') {
        var two = text.slice(i + 1, i + 3);
        var n = parseInt(two, 10);
        var used = 0;
        if (/^[0-9]{2}$/.test(two) && n >= 1 && n <= groups) used = 2;
        else {
          n = parseInt(next, 10);
          if (n >= 1 && n <= groups) used = 1;
        }
        if (used) {
          out += match[n] == null ? '' : match[n];
          i += used;
          continue;
        }
      }
      out += ch;
    }
    return out;
  }

  // Finds all matches as Range objects over the editable's text nodes.
  // Works across text nodes, so a phrase split by bold/italic is still found.
  function findRanges(root, needle, caseSensitive, opts) {
    opts = opts || {};
    if (!needle) return { ranges: [], matches: [], truncated: false, error: '' };
    var selection = opts.selectionOnly ? opts.selection : null;
    if (opts.selectionOnly && (!selection || selection.collapsed
      || !root.contains(selection.startContainer) || !root.contains(selection.endContainer))) {
      return { ranges: [], matches: [], truncated: false, error: '' };
    }
    var nodes = textWalk(root);
    var full = '', map = [];
    nodes.forEach(function (n) {
      if (selection && !selection.intersectsNode(n)) return;
      var from = 0, to = n.data.length;
      if (selection && n === selection.startContainer) from = selection.startOffset;
      if (selection && n === selection.endContainer) to = selection.endOffset;
      if (to <= from) return;
      for (var i = from; i < to; i++) map.push({ node: n, offset: i });
      full += n.data.slice(from, to);
    });
    if (!full) return { ranges: [], matches: [], truncated: false, error: '' };
    var ranges = [];
    var matches = [];
    var truncated = false;
    var wholeWord = !!opts.wholeWord;
    function add(start, end, match) {
      if (end <= start) return false;
      if (ranges.length >= MAX_MATCHES) { truncated = true; return false; }
      var s = map[start], e = map[end - 1];
      if (!s || !e) return true;
      var r = document.createRange();
      r.setStart(s.node, s.offset);
      r.setEnd(e.node, e.offset + 1);
      ranges.push(r);
      if (match) matches.push(match);
      return true;
    }
    function boundaryOk(start, end) {
      return !wholeWord || (!isWordChar(full.charAt(start - 1)) && !isWordChar(full.charAt(end)));
    }
    if (opts.regex) {
      if (needle.length > REGEX_MAX_PATTERN) return { ranges: [], matches: [], truncated: false, error: 'regexTooLong' };
      if (full.length > REGEX_MAX_TEXT) return { ranges: [], matches: [], truncated: false, error: 'searchTooLarge' };
      if (unsafeRegex(needle)) return { ranges: [], matches: [], truncated: false, error: 'regexUnsafe' };
      var re;
      try { re = new RegExp(needle, caseSensitive ? 'g' : 'gi'); }
      catch (err) { return { ranges: [], matches: [], truncated: false, error: 'invalidRegex' }; }
      var m, steps = 0, started = Date.now();
      while ((m = re.exec(full))) {
        if (++steps > REGEX_MAX_STEPS || ((steps & 255) === 0 && Date.now() - started > REGEX_MAX_MS)) {
          return { ranges: [], matches: [], truncated: false, error: 'regexTooSlow' };
        }
        if (!m[0].length) { re.lastIndex++; continue; }
        var end = m.index + m[0].length;
        if (boundaryOk(m.index, end) && add(m.index, end, m) === false) break;
      }
      return { ranges: ranges, matches: matches, truncated: truncated, error: '' };
    }
    var hay = caseSensitive ? full : full.toLowerCase();
    var nd = caseSensitive ? needle : needle.toLowerCase();
    var idx = nd ? hay.indexOf(nd) : -1;
    while (idx !== -1) {
      if (boundaryOk(idx, idx + nd.length) && add(idx, idx + nd.length, null) === false) break;
      idx = hay.indexOf(nd, idx + Math.max(1, nd.length));
    }
    if (idx !== -1 && ranges.length >= MAX_MATCHES) truncated = true;
    return { ranges: ranges, matches: matches, truncated: truncated, error: '' };
  }

  P._initSearch = function () {
    var ed = this;
    var t = function (k, v) { return ed.t(k, v); };
    var cfg = this.options.search || {};
    var enabled = cfg.enabled !== false;
    var hasHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
    var state = { ranges: [], matches: [], truncated: false, current: -1, needle: '', caseSensitive: false,
      wholeWord: false, regex: false, selectionOnly: false, error: '', selection: null };
    var hlAll = null, hlCur = null;

    // Per-instance highlight names from the pool: the ::highlight() rules live in the stylesheet,
    // because a <style> element would break under a strict `style-src 'self'` policy.
    var slot = takeSlot();
    var ownsSlot = slot > 0;
    if (!slot) slot = ((ed.uid - 1) % HIGHLIGHT_SLOTS) + 1;
    var hlName = 'aurora-search-' + slot;
    var hlCurName = 'aurora-search-current-' + slot;
    if (hasHighlights) {
      hlAll = new Highlight();
      hlCur = new Highlight();
      CSS.highlights.set(hlName, hlAll);
      CSS.highlights.set(hlCurName, hlCur);
    }

    var input = document.createElement('input');
    input.type = 'search';
    input.placeholder = t('findPlaceholder');
    input.setAttribute('aria-label', t('find'));
    var rep = document.createElement('input');
    rep.type = 'text';
    rep.placeholder = t('replacePlaceholder');
    rep.setAttribute('aria-label', t('replace'));
    var count = document.createElement('span');
    count.className = 'aurora-search-count';
    count.setAttribute('aria-live', 'polite');
    function btn(label, fn, title) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.title = title || label;
      b.addEventListener('click', fn);
      return b;
    }
    function checkLabel(labelKey) {
      var label = document.createElement('label');
      var box = document.createElement('input');
      box.type = 'checkbox';
      label.appendChild(box);
      label.appendChild(document.createTextNode(' ' + t(labelKey)));
      return { label: label, box: box };
    }
    var cs = checkLabel('matchCase');
    var ww = checkLabel('wholeWord');
    var rx = checkLabel('regex');
    var sel = checkLabel('selectionOnly');
    var csBox = cs.box, wwBox = ww.box, rxBox = rx.box, selBox = sel.box;

    var bar = document.createElement('div');
    bar.className = 'aurora-search-bar';
    bar.setAttribute('role', 'search');
    var prev = btn('‹', function () { step(-1); }, t('prev'));
    var next = btn('›', function () { step(1); }, t('next'));
    var repOne = btn(t('replace'), function () { replaceCurrent(); }, t('replace'));
    var repAll = btn(t('replaceAll'), function () { replaceAll(); }, t('replaceAll'));
    var close = btn('×', function () { closeBar(); }, t('searchClose'));
    close.setAttribute('aria-label', t('searchClose'));
    [input, rep, prev, next, repOne, repAll, cs.label, ww.label, rx.label, sel.label, close, count].forEach(function (el) { bar.appendChild(el); });
    ed.root.classList.add('aurora-has-search');

    function paintAll() {
      if (!hasHighlights) return;
      hlAll.clear(); hlCur.clear();
      state.ranges.forEach(function (r) { hlAll.add(r); });
      if (state.current >= 0 && state.ranges[state.current]) hlCur.add(state.ranges[state.current]);
    }

    function currentSelection() {
      if (!state.selectionOnly) return null;
      var range = state.selection;
      if (range && !range.collapsed && ed.editable.contains(range.commonAncestorContainer)) return range;
      var now = ed._currentRange();
      return now && !now.collapsed ? now : null;
    }

    function run() {
      state.needle = input.value;
      state.caseSensitive = csBox.checked;
      state.wholeWord = wwBox.checked;
      state.regex = rxBox.checked;
      state.selectionOnly = selBox.checked;
      var selection = currentSelection();
      var found = findRanges(ed.editable, state.needle, state.caseSensitive, {
        wholeWord: state.wholeWord, regex: state.regex, selectionOnly: state.selectionOnly, selection: selection
      });
      state.ranges = found.ranges;
      state.matches = found.matches || [];
      state.truncated = !!found.truncated;
      state.error = found.error || '';
      state.current = state.ranges.length ? 0 : -1;
      paintAll();
      updateCount();
      revealCurrent();
    }

    function updateCount() {
      if (state.error) { count.textContent = t(state.error); return; }
      if (!state.needle) { count.textContent = ''; return; }
      count.textContent = state.ranges.length
        ? t('matches', { n: state.ranges.length }) + ' · ' + (state.current + 1) + '/' + state.ranges.length
          + (state.truncated ? ' · ' + t('matchesCapped', { n: state.ranges.length }) : '')
        : t('noMatches');
    }

    function revealCurrent() {
      var r = state.ranges[state.current];
      if (!r) return;
      var el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      // Focus stays in the search input on purpose.
    }

    function step(dir) {
      if (!state.ranges.length) return;
      state.current = (state.current + dir + state.ranges.length) % state.ranges.length;
      paintAll(); updateCount(); revealCurrent();
    }

    function replaceCurrent() {
      var r = state.ranges[state.current];
      if (!r || ed.isLocked()) return;
      var replacement = state.regex && state.matches[state.current]
        ? expandReplacement(rep.value, state.matches[state.current]) : rep.value;
      var at = state.current;
      ed._pushHistory();
      r.deleteContents();
      r.insertNode(document.createTextNode(replacement));
      ed.afterEdit();
      run();
      if (state.ranges.length) {
        state.current = at >= state.ranges.length ? 0 : at;
        paintAll(); updateCount(); revealCurrent();
      }
    }

    function replaceAll() {
      if (!state.needle || state.error || ed.isLocked()) return;
      var found = findRanges(ed.editable, state.needle, state.caseSensitive, {
        wholeWord: state.wholeWord, regex: state.regex, selectionOnly: state.selectionOnly, selection: currentSelection()
      });
      if (found.error || !found.ranges.length) return;
      ed._pushHistory();
      var ranges = found.ranges;
      // Matches inside single text nodes are applied as one string edit per node: deleting and
      // inserting 10,000 separate ranges in one text node is quadratic and freezes the page.
      var single = ranges.every(function (r) { return r.startContainer === r.endContainer; });
      if (single) {
        var nodes = [];
        ranges.forEach(function (r, i) {
          var node = r.startContainer;
          var entry = null;
          for (var k = 0; k < nodes.length; k++) if (nodes[k].node === node) { entry = nodes[k]; break; }
          if (!entry) { entry = { node: node, ops: [] }; nodes.push(entry); }
          entry.ops.push({ start: r.startOffset, end: r.endOffset,
            text: state.regex && found.matches[i] ? expandReplacement(rep.value, found.matches[i]) : rep.value });
        });
        nodes.forEach(function (entry) {
          var value = entry.node.nodeValue || '';
          entry.ops.sort(function (a, b) { return b.start - a.start; });
          entry.ops.forEach(function (op) {
            value = value.slice(0, op.start) + op.text + value.slice(op.end);
          });
          entry.node.nodeValue = value;
        });
      } else {
        // Replace from last to first so earlier ranges stay valid.
        for (var i = ranges.length - 1; i >= 0; i--) {
          var replacement = state.regex && found.matches[i]
            ? expandReplacement(rep.value, found.matches[i]) : rep.value;
          ranges[i].deleteContents();
          ranges[i].insertNode(document.createTextNode(replacement));
        }
      }
      ed.afterEdit();
      ed.notify(t('matches', { n: found.ranges.length }), 'ok');
      run();
    }

    function openBar() {
      var sel = ed._currentRange();
      state.selection = sel && !sel.collapsed ? sel.cloneRange() : null;
      if (sel && !sel.collapsed) input.value = sel.toString().slice(0, 200);
      ed.lockStatus('search');
      ed.setStatus('wide', bar);
      ed.root.classList.add('aurora-search-open');
      input.focus();
      input.select();
      if (input.value) run();
    }

    function closeBar() {
      state.ranges = []; state.matches = []; state.truncated = false; state.current = -1; state.error = ''; state.selection = null;
      paintAll();
      ed.lockStatus(null);
      ed.setStatus('wide', null);
      ed.root.classList.remove('aurora-search-open');
      ed.focus();
    }

    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); closeBar(); }
    });
    rep.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeBar(); });
    [csBox, wwBox, rxBox, selBox].forEach(function (box) { box.addEventListener('change', run); });

    ed.addCommand({
      name: 'search',
      group: 'insert',
      icon: 'find',
      text: null,
      label: 'searchTitle',
      shortcut: 'Mod+f',
      run: function () { if (enabled) openBar(); }
    });
    ed.setFeature('search', enabled);

    ed.registerShortcut('mod+f', function () { if (enabled) openBar(); });
    ed.registerShortcut('mod+h', function () { if (enabled) { openBar(); rep.focus(); } });

    // Keep the highlights valid when the document changes. Our own replaces call run() directly.
    var busy = false;
    ed.on('change', function () {
      if (busy || !state.needle || !bar.isConnected) return;
      busy = true; run(); busy = false;
    });

    ed.on('destroy', function () {
      if (hasHighlights) {
        CSS.highlights.delete(hlName);
        CSS.highlights.delete(hlCurName);
      }
      if (ownsSlot) releaseSlot(slot);
    });

    function readOptions() {
      return { caseSensitive: csBox.checked, wholeWord: wwBox.checked,
        regex: rxBox.checked, selectionOnly: selBox.checked };
    }
    this._search = {
      open: openBar,
      close: closeBar,
      count: function () { return state.ranges.length; },
      enabled: function () { return enabled; },
      options: readOptions,
      setOptions: function (opts) {
        opts = opts || {};
        if ('caseSensitive' in opts) csBox.checked = !!opts.caseSensitive;
        if ('wholeWord' in opts) wwBox.checked = !!opts.wholeWord;
        if ('regex' in opts) rxBox.checked = !!opts.regex;
        if ('selectionOnly' in opts) selBox.checked = !!opts.selectionOnly;
        if (bar.isConnected) run();
        return readOptions();
      },
      setEnabled: function (on) {
        enabled = !!on;
        ed.setFeature('search', enabled);
        if (!enabled && bar.isConnected) closeBar();
        return enabled;
      }
    };
  };

  /** Opens the find bar, optionally searching for `needle` at once. */
  P.openSearch = function (needle, caseSensitive, options) {
    if (!this._search) return this;
    if (typeof caseSensitive === 'object' && caseSensitive !== null) {
      options = caseSensitive;
      caseSensitive = undefined;
    }
    this._search.open();
    var changed = false;
    if (options && typeof options === 'object') {
      this._search.setOptions(options);
      changed = true;
    }
    var bar = this.statusWide.querySelector('.aurora-search-bar');
    if (!bar) return this;
    var box = bar.querySelector('input[type="search"]');
    if (box && needle !== undefined) {
      box.value = String(needle);
      changed = true;
    }
    if (caseSensitive !== undefined) {
      var cs = bar.querySelector('input[type="checkbox"]');
      if (cs) { cs.checked = !!caseSensitive; changed = true; }
    }
    if (changed && box) box.dispatchEvent(new Event('input', { bubbles: true }));
    return this;
  };

  /** Closes the find bar and clears its highlights. */
  P.closeSearch = function () {
    if (this._search) this._search.close();
    return this;
  };

  /** Whether the find button and both shortcuts are on. */
  P.searchEnabled = function () { return this._search ? this._search.enabled() : false; };

  /** Turns the find button and both shortcuts on or off at run time. */
  P.setSearchEnabled = function (on) {
    if (this._search) this._search.setEnabled(on);
    return this;
  };

  /** The number of matches in the open find bar; 0 when it is closed. */
  P.searchCount = function () { return this._search ? this._search.count() : 0; };

  /** Current find/replace option flags. */
  P.searchOptions = function () { return this._search ? this._search.options() : {}; };

  /** Sets find/replace option flags: caseSensitive, wholeWord, regex, selectionOnly. */
  P.setSearchOptions = function (options) {
    if (this._search) this._search.setOptions(options);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-wordcount.js ===== */
/* AuroraDocs — built-in word count.
 *
 * Shows "Words: n · Characters: n" in the right status slot, with the selected word count
 * appended while a selection is inside the editing area.
 *
 * Option:
 *   wordcount: { enabled: true, chars: true, selection: true, onCount: null }
 *     enabled    false hides the counter entirely
 *     chars      false shows words only
 *     selection  false never appends the selected count
 *     onCount    function(stats) called after every count
 *
 * Public methods: wordCount() returns { words, characters, selectedWords }; refreshWordCount().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  function stats(ed) {
    var text = ed.getText().replace(/\u200B/g, '');
    var trimmed = text.trim();
    var words = trimmed ? trimmed.split(/\s+/).length : 0;
    var chars = text.replace(/\s/g, '').length;
    var sel = window.getSelection();
    var selWords = 0;
    if (sel && sel.rangeCount && !sel.isCollapsed && ed.editable.contains(sel.anchorNode)) {
      var st = sel.toString().trim();
      selWords = st ? st.split(/\s+/).length : 0;
    }
    return { words: words, characters: chars, selectedWords: selWords };
  }

  P._initWordCount = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, chars: true, selection: true, onCount: null }, this.options.wordcount || {});
    var on = cfg.enabled !== false;
    var el = document.createElement('span');
    el.className = 'aurora-wordcount';
    el.setAttribute('aria-live', 'off');
    el.hidden = !on;
    ed.statusExtra.parentNode.insertBefore(el, ed.statusExtra);

    function update() {
      if (!on) return;
      var s = stats(ed);
      var text = cfg.chars
        ? ed.t('wordCount', { words: s.words, chars: s.characters })
        : ed.t('words') + ': ' + s.words;
      if (cfg.selection && s.selectedWords) text += ' · ' + ed.t('selected') + ': ' + s.selectedWords;
      el.textContent = text + ' · ';
      if (typeof cfg.onCount === 'function') cfg.onCount.call(ed, s);
      ed.emit('wordcount', s);
    }

    ed.on('change', update);
    ed.on('ready', update);
    document.addEventListener('selectionchange', update);
    ed.on('destroy', function () { document.removeEventListener('selectionchange', update); });
    update();

    this._wordcount = {
      stats: function () { return stats(ed); },
      refresh: update,
      enabled: function () { return on; },
      setEnabled: function (value) {
        on = !!value;
        el.hidden = !on;
        if (on) update();
        return on;
      }
    };
  };

  /** Current counts: words, characters without spaces, and words in the selection. */
  P.wordCount = function () {
    return this._wordcount ? this._wordcount.stats() : stats(this);
  };

  /** Recomputes the status counter now; a no-op when the counter is off. */
  P.refreshWordCount = function () {
    if (this._wordcount) this._wordcount.refresh();
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-image-resize.js ===== */
/* AuroraDocs — built-in image resize and rotate.
 *
 * Click an image in the editing area to select it. A dashed overlay appears over the picture
 * with two handles:
 *   - the square handle at the bottom-right resizes the image, keeping its proportions;
 *   - the round handle above the picture rotates it, in steps of 15 degrees.
 * Click outside the image, or press Escape, to deselect.
 *
 * The new width and height go into the image's attributes, and the rotation is saved as a
 * rotate() transform with a data-rotate attribute, so both survive save and reload. The overlay
 * and handles are editor UI (data-aurora-ui) and are never saved.
 *
 * An image with data-aurora-no-resize is not selectable and cannot be resized or rotated, even by
 * the public methods: plugins use it for pictures that are part of a larger widget, such as the
 * tiles of the map plugin's static map.
 *
 * Option:
 *   imageResize: { enabled: true, minSize: 24, step: 15 }
 *
 * Public methods: selectImage(img), deselectImage(), focusImageHandle(), rotateImage(img, deg),
 * resizeImage(img, width), imageResizeEnabled(), setImageResizeEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  function normaliseAngle(deg) {
    var a = ((Number(deg) || 0) % 360 + 360) % 360;
    if (a > 180) a -= 360;
    return Math.round(a * 1000) / 1000;
  }

  P._initImageResize = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, minSize: 24, step: 15 }, this.options.imageResize || {});
    var on = cfg.enabled !== false;
    var current = null;      // the selected <img>
    var overlay = null;      // the editor-UI box over it
    var drag = null;         // the active drag, if any

    function rotationOf(img) {
      var d = parseFloat(img.getAttribute('data-rotate'));
      if (!isNaN(d)) return normaliseAngle(d);
      var m = /rotate\(\s*(-?[\d.]+)deg\s*\)/i.exec(img.getAttribute('style') || '');
      return m ? normaliseAngle(parseFloat(m[1])) : 0;
    }

    function applyRotation(img, deg) {
      var a = normaliseAngle(deg);
      if (a === 0) {
        img.removeAttribute('data-rotate');
        var st = (img.getAttribute('style') || '').replace(/transform\s*:[^;]*;?\s*/i, '').trim();
        if (st) img.setAttribute('style', st); else img.removeAttribute('style');
      } else {
        img.setAttribute('data-rotate', String(a));
        var rest = (img.getAttribute('style') || '').replace(/transform\s*:[^;]*;?\s*/i, '').trim();
        img.setAttribute('style', (rest ? rest + '; ' : '') + 'transform: rotate(' + a + 'deg)');
      }
      return a;
    }

    function build() {
      overlay = document.createElement('div');
      overlay.className = 'aurora-img-overlay';
      overlay.setAttribute('data-aurora-ui', '');
      // The handles are keyboard reachable, so the overlay is a labelled group, not hidden.
      overlay.setAttribute('role', 'group');
      overlay.setAttribute('aria-label', ed.t('imageResize'));
      // Structural styles are inline as well as in the stylesheet: a host stylesheet that
      // targets bare divs (a CMS, for example) must not stop the handles from appearing.
      overlay.style.position = 'absolute';
      overlay.style.boxSizing = 'border-box';
      overlay.style.zIndex = '3';
      overlay.style.pointerEvents = 'none';
      overlay.style.transformOrigin = 'center center';
      var rot = document.createElement('div');
      rot.className = 'aurora-img-rotate';
      rot.setAttribute('role', 'button');
      rot.setAttribute('tabindex', '0');
      rot.setAttribute('title', ed.t('imageRotateHandle') + ' (↑ ↓)');
      rot.setAttribute('aria-label', ed.t('imageRotateHandle'));
      var res = document.createElement('div');
      res.className = 'aurora-img-resize';
      res.setAttribute('role', 'button');
      res.setAttribute('tabindex', '0');
      res.setAttribute('title', ed.t('imageResizeHandle') + ' (← →)');
      res.setAttribute('aria-label', ed.t('imageResizeHandle'));
      [rot, res].forEach(function (handle) {
        handle.style.position = 'absolute';
        handle.style.display = 'block';
        handle.style.boxSizing = 'border-box';
        handle.style.pointerEvents = 'auto';
      });
      overlay.appendChild(rot);
      overlay.appendChild(res);
      // Mount inside the editor root, not on document.body: the root holds the sticky toolbar, so
      // the overlay shares its stacking context and the toolbar stays above it when content scrolls.
      ed.root.appendChild(overlay);
      rot.addEventListener('pointerdown', startRotate);
      res.addEventListener('pointerdown', startResize);
      rot.addEventListener('keydown', onRotateKey);
      res.addEventListener('keydown', onResizeKey);
    }

    /** Arrow keys resize (−/+ 10 px, Shift for 1 px) and rotate (± the step). */
    function onResizeKey(e) {
      if (!current || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); e.stopPropagation();
      var delta = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 10);
      resize(current, layoutSize(current).w + delta);
      afterKeyboardEdit();
    }
    function onRotateKey(e) {
      if (!current) return;
      var rad = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!rad) return;
      e.preventDefault(); e.stopPropagation();
      applyRotation(current, rotationOf(current) + rad * cfg.step);
      afterKeyboardEdit();
    }
    function afterKeyboardEdit() {
      position();
      ed.emit('change');
      ed._setDirty && ed._setDirty(true);
      ed._pushHistory && ed._pushHistory();
    }

    /** The image's size before any rotation. getBoundingClientRect() would return the
     *  bounding box of a rotated picture, so the overlay is sized from offset values. */
    function layoutSize(img) {
      return { w: img.offsetWidth || img.getBoundingClientRect().width, h: img.offsetHeight || img.getBoundingClientRect().height };
    }

    function position() {
      if (!overlay || !current) return;
      var r = current.getBoundingClientRect();
      var rootBox = ed.root.getBoundingClientRect();
      var size = layoutSize(current);
      // The overlay sits inside the editor root, so measure the centre from the root's top-left.
      var cx = r.left + r.width / 2 - rootBox.left;
      var cy = r.top + r.height / 2 - rootBox.top;
      overlay.style.width = size.w + 'px';
      overlay.style.height = size.h + 'px';
      overlay.style.left = (cx - size.w / 2) + 'px';
      overlay.style.top = (cy - size.h / 2) + 'px';
      overlay.style.transform = 'rotate(' + rotationOf(current) + 'deg)';
    }

    function select(img) {
      if (!on || !img || img.tagName !== 'IMG') return;
      if (noResize(img)) { deselect(); return; }
      if (!overlay) build();
      current = img;
      overlay.hidden = false;
      overlay.style.display = 'block';   // a host's div rule must not beat the visible state
      position();
    }

    function deselect() {
      current = null;
      if (overlay) { overlay.hidden = true; overlay.style.display = 'none'; }
    }

    function startResize(e) {
      if (!current) return;
      e.preventDefault(); e.stopPropagation();
      var r = current.getBoundingClientRect();
      drag = { kind: 'resize', startX: e.clientX, startW: layoutSize(current).w, ratio: r.height ? r.width / r.height : 1, img: current };
      e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endDrag);
    }

    function startRotate(e) {
      if (!current) return;
      e.preventDefault(); e.stopPropagation();
      var r = current.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      drag = { kind: 'rotate', cx: cx, cy: cy, start: rotationOf(current), a0: Math.atan2(e.clientY - cy, e.clientX - cx), img: current };
      e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endDrag);
    }

    function onMove(e) {
      if (!drag) return;
      if (drag.kind === 'resize') {
        var w = Math.max(cfg.minSize, drag.startW + (e.clientX - drag.startX));
        resize(drag.img, w);
      } else {
        var a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
        var deg = drag.start + (a - drag.a0) * 180 / Math.PI;
        applyRotation(drag.img, Math.round(deg / cfg.step) * cfg.step);
      }
      position();
    }

    function endDrag() {
      if (!drag) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', endDrag);
      drag = null;
      ed.emit('change');
      ed._setDirty && ed._setDirty(true);
      if (ed._pushHistory) ed._pushHistory();
      position();
    }

    // Public methods accept only an <img>; anything else returns null instead of throwing.
    function isImage(img) { return !!img && img.nodeName === 'IMG'; }
    /** Pictures that belong to a widget (a map's tiles, for example) opt out of the overlay. */
    function noResize(img) { return isImage(img) && img.hasAttribute('data-aurora-no-resize'); }

    /** Sets the width (height follows the picture's proportions). Returns the new size. */
    function resize(img, w) {
      var ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null;
      var curr = layoutSize(img);
      var aspect = ratio || (curr.h ? curr.w / curr.h : 1);
      var width = Math.max(cfg.minSize, Math.round(w));
      var height = Math.max(cfg.minSize, Math.round(width / aspect));
      img.setAttribute('width', String(width));
      img.setAttribute('height', String(height));
      // An inline style size (for example style="width:300px") overrides the attributes.
      img.style.width = width + 'px';
      img.style.height = height + 'px';
      return { width: width, height: height };
    }

    // Selecting an image on click; clicking elsewhere clears the selection.
    var host = ed.editable;
    function onClick(e) {
      var target = e.target;
      if (target && target.tagName === 'IMG' && host.contains(target)) select(target);
      else deselect();
    }
    function onEscape(e) { if (e.key === 'Escape') deselect(); }
    // A click anywhere outside the image and its handles clears the selection.
    function onOutside(e) {
      if (!current) return;
      var target = e.target;
      if (target === current || (overlay && overlay.contains(target))) return;
      deselect();
    }
    host.addEventListener('click', onClick);
    document.addEventListener('keydown', onEscape);
    document.addEventListener('pointerdown', onOutside);
    window.addEventListener('resize', position);
    host.addEventListener('scroll', position);
    document.addEventListener('scroll', position, true);
    // The page-level listeners outlive the editor, so they are removed with it.
    ed.on('destroy', function () {
      host.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onEscape);
      document.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('resize', position);
      host.removeEventListener('scroll', position);
      document.removeEventListener('scroll', position, true);
    });

    this._imageResize = {
      enabled: function () { return on; },
      /** Focuses the resize handle, so a keyboard user can adjust a selected image. */
      focusHandle: function () {
        var handle = overlay && overlay.querySelector('.aurora-img-resize');
        if (handle) { handle.focus(); return true; }
        return false;
      },
      setEnabled: function (value) { on = !!value; if (!on) deselect(); return this; },
      select: select,
      deselect: deselect,
      rotate: function (img, deg) {
        if (!isImage(img) || noResize(img)) return null;
        var a = applyRotation(img, deg); if (current === img) position(); return a;
      },
      resize: function (img, w) {
        if (!isImage(img) || noResize(img)) return null;
        var s = resize(img, w); if (current === img) position(); return s;
      }
    };
  };

  /** Selects an image and shows the resize/rotate overlay over it. */
  P.selectImage = function (img) {
    if (this._imageResize && img && img.hasAttribute && img.hasAttribute('data-aurora-no-resize')) {
      this._imageResize.deselect();
      return this;
    }
    if (this._imageResize) this._imageResize.select(img);
    return this;
  };

  /** Removes the overlay. */
  P.deselectImage = function () {
    if (this._imageResize) this._imageResize.deselect();
    return this;
  };

  /** Focuses the resize handle. Returns false when no image is selected. */
  P.focusImageHandle = function () {
    return this._imageResize ? this._imageResize.focusHandle() : false;
  };

  /** Sets an image's rotation in degrees, normalised to -180..180. Returns the angle. */
  P.rotateImage = function (img, deg) {
    return this._imageResize ? this._imageResize.rotate(img, deg) : null;
  };

  /** Sets an image's width, keeping its proportions. Returns { width, height }. */
  P.resizeImage = function (img, width) {
    return this._imageResize ? this._imageResize.resize(img, width) : null;
  };

  P.imageResizeEnabled = function () { return this._imageResize ? this._imageResize.enabled() : false; };

  P.setImageResizeEnabled = function (on) {
    if (this._imageResize) this._imageResize.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-image-slots.js ===== */
/* AuroraDocs — built-in image slots.
 *
 * A snippet or template can mark an image as a slot: <img data-aurora-slot="hero" src="...">.
 * Clicking a slot opens the file manager in image mode; the picked file replaces the slot's
 * picture, and the editor is marked changed.
 *
 * Slots show a dashed outline while the feature is on. The outline is a UI marker and is removed
 * from the saved HTML, so the content stays clean.
 *
 * Option:
 *   imageSlots: { enabled: true, onPick: null }
 *     enabled  false turns the outline and the click picker off
 *     onPick   function(slotName, url, ref) called after a pick
 *
 * Public methods: imageSlots() lists the slot names; pickImageSlot(name) opens the picker for one;
 * imageSlotsEnabled(), setImageSlotsEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var SLOT_ATTR = 'data-aurora-slot';
  var MARK_CLASS = 'aurora-slot-mark';

  P._initImageSlots = function () {
    var ed = this;
    var opts = this.options.imageSlots || {};
    var on = opts.enabled !== false;

    function editable() { return ed.editable; }

    function slotImages() {
      var root = editable();
      return root ? Array.prototype.slice.call(root.querySelectorAll('img[' + SLOT_ATTR + ']')) : [];
    }

    function markSlots() {
      slotImages().forEach(function (img) {
        if (on) {
          img.classList.add(MARK_CLASS);
          img.setAttribute('title', ed.t('imageSlotsHint'));
        } else {
          img.classList.remove(MARK_CLASS);
          img.removeAttribute('title');
        }
      });
    }

    // Pick a file for one slot. Resolves to the URL, or null if the writer cancelled.
    function pick() {
      return new Promise(function (resolve) {
        var done = false;
        ed.openFileManager({
          mode: 'image',
          onPick: function (url) {
            if (done) return;
            done = true;
            resolve(url);
          },
          // The picker closed without a pick.
          onCancel: function () { if (!done) { done = true; resolve(null); } }
        });
      });
    }

    function applyUrl(slotName, img, url, ref) {
      // Accept only a URL the sanitiser keeps: parse it as an image and read the src back.
      // A script scheme or other unsafe address comes back without a src, so it is refused.
      var probe = document.createElement('div');
      AuroraDocs.setHTML(probe, ed.sanitize('<img>'));
      probe.firstChild.setAttribute('src', url);
      var kept = ed.sanitize(probe.innerHTML);
      var keptDom = document.createElement('div');
      AuroraDocs.setHTML(keptDom, kept);
      var keptSrc = keptDom.querySelector('img') && keptDom.querySelector('img').getAttribute('src');
      if (!keptSrc || keptSrc !== url) {
        ed.notify(ed.t('imageSlotsBadFile') || 'That file cannot be used as an image.', 'error');
        return false;
      }
      img.setAttribute('src', url);
      if (ref && ref.name && !img.getAttribute('alt')) img.setAttribute('alt', ref.name.replace(/\.[a-z0-9]+$/i, ''));
      ed._setDirty(true);
      ed.emit('change');
      if (typeof opts.onPick === 'function') opts.onPick(slotName, url, ref);
      return true;
    }

    function findSlot(name) {
      return slotImages().filter(function (img) { return img.getAttribute(SLOT_ATTR) === name; })[0] || null;
    }

    function openSlot(img) {
      var name = img.getAttribute(SLOT_ATTR);
      pick(name).then(function (url) {
        if (url == null) return;
        var target = findSlot(name) || img;
        applyUrl(name, target, url, null);
      });
    }

    // Clicking a slot image opens the picker for that slot.
    editable() && editable().addEventListener('click', function (e) {
      var img = e.target && e.target.closest ? e.target.closest('img[' + SLOT_ATTR + ']') : null;
      if (!img || !on) return;
      e.preventDefault();
      openSlot(img);
    });

    // Keyboard access: a slot image takes focus with Tab, and Enter or Space opens its picker.
    // The browser moves focus out of a focused image before Enter is handled, so Enter is matched
    // on the caret instead: when the caret sits right next to a slot, Enter opens it.
    function slotNextToCaret() {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;
      var r = sel.getRangeAt(0), node = r.startContainer, off = r.startOffset;
      var el = node.nodeType === 1 ? node : node.parentNode;
      if (!el || !editable() || !editable().contains(el)) return null;
      var before = node.nodeType === 1 ? node.childNodes[off - 1] : (off === 0 ? node.previousSibling : null);
      var after = node.nodeType === 1 ? node.childNodes[off] : (off === node.textContent.length ? node.nextSibling : null);
      var cand = [before, after];
      for (var i = 0; i < cand.length; i++) {
        var c = cand[i];
        if (c && c.nodeType === 1 && c.matches && c.matches('img[' + SLOT_ATTR + ']')) return c;
      }
      return null;
    }

    function keyboardSlot(e) {
      if (!on) return;
      var target = e.target;
      var focusedSlot = target && target.nodeType === 1 && target.matches && target.matches('img[' + SLOT_ATTR + ']') ? target : null;
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (!focusedSlot) return;
        e.preventDefault(); e.stopPropagation();
        openSlot(focusedSlot);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var next = focusedSlot || slotNextToCaret();
        if (!next) return;
        e.preventDefault(); e.stopPropagation();
        openSlot(next);
      }
    }
    editable() && editable().addEventListener('keydown', keyboardSlot, true);

    function markFocusable() {
      slotImages().forEach(function (img) {
        if (on) {
          img.setAttribute('tabindex', '0');
          img.setAttribute('role', 'button');
          img.setAttribute('aria-label', (img.getAttribute('alt') || img.getAttribute(SLOT_ATTR)) + ' – change image');
        } else {
          img.removeAttribute('tabindex');
          img.removeAttribute('role');
          img.removeAttribute('aria-label');
        }
      });
    }

    ed.on('change', function () { markSlots(); markFocusable(); });
    ed.on('ready', function () { markSlots(); markFocusable(); });

    this._imageSlots = {
      slots: function () {
        return slotImages().map(function (img) { return img.getAttribute(SLOT_ATTR); });
      },
      pick: function (name) {
        return pick(name).then(function (url) {
          if (url == null) return null;
          var img = findSlot(name);
          // Resolve null for a refused address, so the caller never receives an unsafe URL.
          if (!img || !applyUrl(name, img, url, null)) return null;
          return url;
        });
      },
      enabled: function () { return on; },
      setEnabled: function (value) { on = !!value; markSlots(); markFocusable(); return this; }
    };
  };

  /** The slot names found in the document, in order. */
  P.imageSlots = function () { return this._imageSlots ? this._imageSlots.slots() : []; };

  /** Opens the file manager for a named slot. Resolves to the URL, or null. */
  P.pickImageSlot = function (name) {
    return this._imageSlots ? this._imageSlots.pick(name) : Promise.resolve(null);
  };

  P.imageSlotsEnabled = function () { return this._imageSlots ? this._imageSlots.enabled() : false; };

  P.setImageSlotsEnabled = function (on) {
    if (this._imageSlots) this._imageSlots.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-alt-prompt.js ===== */
/* AuroraDocs — built-in alt-text prompt.
 *
 * After an edit, any image with no useful alt text gets a small prompt: type a description, or
 * mark the image decorative. The prompt is removed from the saved HTML, so it never leaks into
 * content.
 *
 * "No useful alt" means: no alt attribute, a blank alt (unless it is marked decorative), or an
 * alt that is only a file name such as IMG_2041.jpg or photo-1.png.
 *
 * Option:
 *   altPrompt: { enabled: true, fileName: true }
 *     enabled   false starts with the prompts off
 *     fileName  false does not treat file-name-like alt text as missing
 *
 * Public methods: checkAltText() lists the sources of the images that need text;
 * altPromptEnabled(), setAltPromptEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var FILE_NAME = /\.(jpe?g|png|gif|webp|svg|avif|bmp|tiff?|heic)$/i;
  var PROMPT_ATTR = 'data-aurora-alt-prompt';

  function needsText(img, fileNameCheck) {
    if (img.getAttribute('role') === 'presentation' || img.getAttribute('aria-hidden') === 'true') return false;
    if (!img.hasAttribute('alt')) return true;
    var alt = img.getAttribute('alt').trim();
    if (alt === '') return img.getAttribute('data-decorative') !== 'true';
    return fileNameCheck && FILE_NAME.test(alt);
  }

  P._initAltPrompt = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, fileName: true }, this.options.altPrompt || {});
    var on = cfg.enabled !== false;
    var t = function (k) { return ed.t(k); };
    var scheduled = false;

    function imagesNeedingText() {
      return Array.prototype.filter.call(ed.editable.querySelectorAll('img'), function (img) {
        return needsText(img, cfg.fileName);
      });
    }

    /** Removes any prompts we added. Nothing else is touched. */
    function clearPrompts() {
      Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + PROMPT_ATTR + ']'), function (n) { n.parentNode.removeChild(n); });
    }

    function describe(img, prompt) {
      var input = prompt.querySelector('input');
      var value = input.value.trim();
      if (!value) { input.focus(); return; }
      img.setAttribute('alt', value);
      img.removeAttribute('data-decorative');
      prompt.parentNode.removeChild(prompt);
      ed.afterEdit();
    }

    function markDecorative(img, prompt) {
      img.setAttribute('alt', '');
      img.setAttribute('data-decorative', 'true');
      prompt.parentNode.removeChild(prompt);
      ed.afterEdit();
    }

    function promptFor(img) {
      var box = document.createElement('div');
      box.setAttribute(PROMPT_ATTR, '');
      box.setAttribute('data-aurora-ui', '');
      box.setAttribute('contenteditable', 'false');
      box.className = 'aurora-alt-prompt';
      var label = document.createElement('label');
      label.textContent = t('altPromptLabel');
      var input = document.createElement('input');
      input.type = 'text';
      input.placeholder = t('altPromptHint');
      input.setAttribute('aria-label', t('altPromptLabel'));
      label.appendChild(input);
      var save = document.createElement('button');
      save.type = 'button';
      save.textContent = t('altPromptSave');
      save.addEventListener('click', function () { describe(img, box); });
      var deco = document.createElement('button');
      deco.type = 'button';
      deco.textContent = t('altPromptDecorative');
      deco.addEventListener('click', function () { markDecorative(img, box); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); describe(img, box); }
      });
      box.appendChild(label);
      box.appendChild(save);
      box.appendChild(deco);
      return box;
    }

    /**
     * Brings the prompts in line with the images. A prompt that already belongs to an image
     * still needing text is kept as it is, so typing in it is not lost when the editor re-runs
     * this after each keystroke. Prompts for images that no longer need text are removed, and
     * new ones are added.
     */
    function refresh() {
      if (!on) { clearPrompts(); return; }
      var wanted = imagesNeedingText();
      var existing = Array.prototype.slice.call(ed.editable.querySelectorAll('[' + PROMPT_ATTR + ']'));
      existing.forEach(function (box) {
        var img = box.previousElementSibling;
        if (!img || wanted.indexOf(img) < 0) box.parentNode.removeChild(box);
      });
      wanted.forEach(function (img) {
        var next = img.nextElementSibling;
        if (next && next.hasAttribute && next.hasAttribute(PROMPT_ATTR)) return;
        img.parentNode.insertBefore(promptFor(img), img.nextSibling);
      });
    }

    function schedule() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function () { scheduled = false; refresh(); }, 0);
    }

    ed.on('change', schedule);
    ed.on('ready', refresh);

    this._altPrompt = {
      enabled: function () { return on; },
      setEnabled: function (value) { on = !!value; refresh(); return this; },
      check: function () { return imagesNeedingText().map(function (img) { return img.getAttribute('src'); }); }
    };
  };

  /** The sources of the images that still need alt text. */
  P.checkAltText = function () { return this._altPrompt ? this._altPrompt.check() : []; };

  P.altPromptEnabled = function () { return this._altPrompt ? this._altPrompt.enabled() : false; };

  P.setAltPromptEnabled = function (on) {
    if (this._altPrompt) this._altPrompt.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-ui.js ===== */
/* AuroraDocs — UI: toolbar, popovers, colour, fonts, context menu, keyboard and code view. */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  /* ---------- icons ---------- */

  // Active SVG elements are dropped from an icon before it is shown. Matching on the DOM rather
  // than on the text matters: an attribute split by a "/" or a newline slips past a regex.
  var SVG_DROP = /^(script|foreignObject|iframe|object|embed|audio|video|animate|animateMotion|animateTransform|set)$/i;

  function cleanSVG(text) {
    if (!text) return null;
    // Parsed in an inert <template>: nothing in an icon can run while it is being cleaned.
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, String(text)
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, ''));
    var svg = tpl.content.querySelector('svg');
    if (!svg) return null;
    Array.prototype.slice.call(svg.querySelectorAll('*')).forEach(function (el) {
      if (SVG_DROP.test(el.localName || el.nodeName)) el.parentNode.removeChild(el);
    });
    // Check the root as well as every remaining node: the root can carry handlers too.
    [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*'))).forEach(function (el) {
      Array.prototype.slice.call(el.attributes || []).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var value = String(attr.value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
        if (name.indexOf('on') === 0) { el.removeAttribute(attr.name); return; }
        if ((name === 'href' || name === 'xlink:href' || name === 'src') && /^(javascript|vbscript|data):/i.test(value)) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return svg.outerHTML;
  }

  /** Command names are camelCase (alignLeft); icon files and keys are kebab-case (align-left). */
  function iconKey(name) {
    return String(name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }

  P._iconNode = function (name) {
    var url = iconKey(name);
    var svg = cleanSVG(this._icons[url]);
    var span = make('span', { class: 'aurora-icon', 'aria-hidden': 'true' });
    if (svg) {
      var tpl = document.createElement('template');
      AuroraDocs.setHTML(tpl, svg);
      var el = tpl.content.querySelector('svg');
      if (el) {
        el.setAttribute('focusable', 'false');
        if (el.getAttribute('data-mirror') === 'true') el.setAttribute('data-mirror', 'true');
        span.appendChild(document.importNode(el, true));
        return span;
      }
    }
    return null;
  };

  /* ---------- shortcut labels ---------- */

  P._shortcutFor = function (cmd) {
    var keys = this.options.shortcuts && this.options.shortcuts.keys || {};
    var combo = keys[cmd.name] || cmd.shortcut;
    return combo || null;
  };

  // The shortcut of a command looked up by name, or null. Menu items use it so the key they show
  // always matches the command they run, including any custom key set in the options.
  P._cmdShortcut = function (name) {
    var cmd = this.commands && this.commands.get(name);
    return cmd ? this._shortcutFor(cmd) : null;
  };

  // The ARIA form of a combo (aria-keyshortcuts): Mod becomes Meta on Mac and Control elsewhere.
  P._ariaKeys = function (combo) {
    if (!combo) return '';
    return combo.split('+').map(function (p) {
      var k = p.trim();
      if (/^mod$/i.test(k)) return AuroraDocs.isMac ? 'Meta' : 'Control';
      if (/^alt$/i.test(k)) return 'Alt';
      if (/^shift$/i.test(k)) return 'Shift';
      return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
    }).join('+');
  };

  P._shortcutLabel = function (combo) {
    if (!combo) return '';
    return combo.split('+').map(function (p) {
      var k = p.trim();
      if (/^mod$/i.test(k)) return AuroraDocs.isMac ? '⌘' : 'Ctrl';
      if (/^alt$/i.test(k)) return AuroraDocs.isMac ? '⌥' : 'Alt';
      if (/^shift$/i.test(k)) return AuroraDocs.isMac ? '⇧' : 'Shift';
      return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
    }).join(AuroraDocs.isMac ? '' : '+');
  };

  /* ---------- toolbar rendering ---------- */

  /** Keeps the save button's dirty or clean class in step with the editor's dirty flag. */
  P._syncSaveButton = function () {
    var saveBtn = this.toolbar && this.toolbar.querySelector('[data-cmd="save"]');
    if (!saveBtn) return;
    var state = this._saveState || 'idle';
    saveBtn.classList.toggle('aurora-save-dirty', !!this._dirty);
    saveBtn.classList.toggle('aurora-save-clean', !this._dirty);
    saveBtn.classList.toggle('aurora-save-saving', state === 'saving');
    saveBtn.classList.toggle('aurora-save-saved', state === 'saved');
    saveBtn.classList.toggle('aurora-save-error', state === 'error');
    saveBtn.setAttribute('aria-busy', state === 'saving' ? 'true' : 'false');
    var suffix = state === 'saving' ? this.t('saving') : state === 'saved' ? this.t('saved') : state === 'error' ? this.t('saveFailed') : '';
    saveBtn.setAttribute('aria-label', this.t('save') + (suffix ? ' — ' + suffix : ''));
  };

  /** Ribbon mode: a tabbed Office-style bar. It needs a horizontal toolbar, so side placements keep the flat bar. */
  P._ribbonOn = function () {
    return !!this.options.ribbon && this.options.placement === 'top' && !this._ribbonEmpty;
  };

  /** true or a layout object; callers always see an object. */
  P._ribbonConfig = function () {
    var r = this.options.ribbon;
    return r && typeof r === 'object' ? r : {};
  };

  /** The contextual tab for the caret: table, image or link, or null in ordinary text. */
  P._ribbonContext = function () {
    if (!this._ribbonOn() || this._locked || this.mode !== 'wysiwyg') return null;
    var r = this._currentRange();
    if (!r || !this.editable.contains(r.startContainer)) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    var found = {};
    if (n && n.nodeName === 'IMG') found.image = true;
    var at = r.startContainer.nodeType === 1 && r.startContainer.childNodes[r.startOffset];
    if (at && at.nodeName === 'IMG') found.image = true;
    while (n && n !== this.editable) {
      if (n.nodeName === 'IMG') found.image = true;
      else if (n.nodeName === 'TABLE') found.table = true;
      n = n.parentNode;
    }
    if (found.image) return 'image';
    if (this._linkAtCaret && this._linkAtCaret()) return 'link';
    if (found.table) return 'table';
    return null;
  };

  /**
   * Rebuilding only when the caret crosses into or out of a table, image or link keeps selection
   * cheap. Entering a context activates its tab and remembers the tab to return to; leaving goes
   * back to that tab, unless the user has already picked another tab while inside the context.
   */
  P._syncRibbonContext = function () {
    if (!this._ribbonOn()) return;
    var next = this._ribbonContext();
    if (next === this._ribbonContextId || this._openPopover) return;
    var prevContext = this._ribbonContextId;
    this._ribbonContextId = next;
    if (next) {
      // Only a real tab is remembered; a context switch keeps the tab from before the first one.
      if (this._ribbonTab !== prevContext) this._ribbonPrevTab = this._ribbonTab;
      this._ribbonTab = next;
    } else {
      if (this._ribbonTab === prevContext) this._ribbonTab = this._ribbonPrevTab || 'home';
      this._ribbonPrevTab = null;
    }
    this._renderToolbar();
  };

  /** On phones, "auto" puts the toolbar below the text; explicit bottom does so at every width. */
  P._applyMobileToolbar = function () {
    if (!this.root || this.options.placement !== 'top') return;
    var mode = this.options.mobileToolbar || 'top';
    var narrow = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    var on = mode === 'bottom' || (mode === 'auto' && narrow);
    this.root.classList.toggle('aurora-mobile-bottom', !!on);
  };

  /**
   * The four command menus. Grouped menus register them as dropdowns and the ribbon uses the same
   * member lists as tabs, so adding a command to Insert cannot add it in one mode and miss it in the other.
   */
  P._menuGroups = function () {
    return [
      { name: 'insertMenu', icon: 'image', accessKey: 'i', members: ['link', 'image', 'video', 'audio', 'map', 'table', 'hr', 'codeBlock', 'footnote', 'comment', 'emoji', 'templates', 'snippets'] },
      { name: 'reviewMenu', icon: 'revisions', accessKey: 'r', members: ['trackChanges', 'revisions', 'commentList', 'spellcheck', 'linkCheck', 'a11yCheck'] },
      { name: 'viewMenu', icon: 'fullscreen', accessKey: 'v', handlesCode: true, members: ['readOnly', 'theme-select', 'blocks'] },
      { name: 'moreMenu', icon: 'help', accessKey: 'm', members: ['print', 'markdown', 'seo', 'google-fonts', 'help', 'about'] }
    ];
  };

  var GROUP_LABELS = {
    history: 'groupHistory', text: 'groupText', font: 'groupFont', inline: 'groupInline',
    colour: 'groupColour', align: 'groupAlign', lists: 'groupLists', insert: 'groupInsert',
    view: 'groupView', file: 'groupFile', about: 'groupAbout', plugin: 'groupPlugins', review: 'groupReview',
    tableRows: 'groupTableRows', tableCells: 'groupTableCells', tableData: 'groupTableData',
    image: 'groupImage', link: 'groupLink'
  };

  /** The caption under a ribbon group. Unknown plugin groups fall back to the group name. */
  P._groupLabel = function (group) {
    var key = GROUP_LABELS[group];
    if (key) return this.t(key);
    var name = String(group || '');
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  /**
   * The tabs and their commands. Default tabs are Home plus the four menu tabs; a `ribbon.tabs`
   * array replaces them. Commands may name a tab/group/order with `ribbonTab`, `ribbonGroup` and
   * `ribbonOrder`, so plugins and applications can place their work without touching this map.
   */
  P._ribbonTabs = function () {
    var self = this;
    var cfg = this._ribbonConfig();
    var custom = !!(cfg.tabs && cfg.tabs.length);
    var menu = this._menuGroups();
    var inMenu = {};
    menu.forEach(function (g) {
      var tab = g.name.replace(/Menu$/, '');
      g.members.forEach(function (m) { inMenu[m] = tab; });
    });
    // Tabs in strip order, with their command names.
    var tabs = [];
    if (custom) {
      cfg.tabs.forEach(function (tab) { tabs.push({ id: String(tab.id), label: tab.label || tab.id, members: (tab.members || []).slice() }); });
    } else {
      tabs.push({ id: 'home', label: 'ribbonHome', members: [] });
      menu.forEach(function (g) { tabs.push({ id: g.name.replace(/Menu$/, ''), label: g.name, members: g.members.slice() }); });
    }
    var byId = {};
    var inTab = {};
    tabs.forEach(function (t) {
      byId[t.id] = t;
      t.members.forEach(function (m) { inTab[m] = t.id; });
    });
    var extra = [];
    this.commands.forEach(function (cmd) {
      if (self.features[cmd.name] === false || cmd.hidden || cmd.contextual || cmd.noRibbon || inTab[cmd.name]) return;
      // A custom layout is exact: only its members and commands that explicitly name one of its tabs appear.
      var target = cmd.ribbonTab && byId[cmd.ribbonTab] ? cmd.ribbonTab
        : custom ? null
        : inMenu[cmd.name] || (byId.home ? 'home' : null);
      if (target) extra.push({ cmd: cmd, tab: target });
    });
    extra.sort(function (a, b) {
      var ao = a.cmd.ribbonOrder, bo = b.cmd.ribbonOrder;
      return ao == null ? (bo == null ? 0 : 1) : bo == null ? -1 : ao - bo;
    });
    extra.forEach(function (item) { byId[item.tab].members.push(item.cmd.name); });
    var out = tabs.map(function (tab) {
      return {
        id: tab.id, label: tab.label,
        commands: tab.members.map(function (m) { return self.commands.get(m); })
          .filter(function (cmd) { return !!cmd && self.features[cmd.name] !== false && !cmd.hidden; })
      };
    }).filter(function (tab) { return tab.commands.length; });
    var hiddenTabs = (this._ribbonCustom && this._ribbonCustom.hiddenTabs) || [];
    if (hiddenTabs.length) out = out.filter(function (tab) { return hiddenTabs.indexOf(tab.id) < 0; });
    var context = this._ribbonContext();
    if (context) {
      var contextual = [];
      this.commands.forEach(function (cmd) {
        if (cmd.contextual === context && self.features[cmd.name] !== false) contextual.push(cmd);
      });
      contextual.sort(function (a, b) { return (a.ribbonOrder || 0) - (b.ribbonOrder || 0); });
      if (contextual.length) out.push({ id: context, label: context + 'Tab', commands: contextual, contextual: true });
    }
    return out;
  };

  /** Renders the tab strip, Quick Access, the overflow controls and every panel. */
  P._renderRibbon = function (tabs) {
    var self = this;
    var cfg = this._ribbonConfig();
    if (this._ribbonMinimized === undefined) this._ribbonMinimized = !!cfg.minimized;
    tabs = tabs || this._ribbonTabs();
    if (!tabs.length) return;
    var active = this._ribbonTab;
    if (!tabs.some(function (t) { return t.id === active; })) active = tabs[0].id;
    this._ribbonTab = active;
    var prefix = 'aurora-rb-' + this.uid + '-';
    var qat = this._buildRibbonQat(cfg);
    if (qat) this.toolbar.appendChild(qat);
    // The pin is not a tab, so the tablist sits inside a strip that can also hold it.
    var tabbar = make('div', { class: 'aurora-ribbon-tabs' });
    var tablist = make('div', { class: 'aurora-ribbon-tablist', role: 'tablist', 'aria-label': this.t('ribbon') });
    var panels = make('div', { class: 'aurora-ribbon-panels' });
    tabs.forEach(function (tab) {
      var selected = tab.id === active;
      var tabId = prefix + 'tab-' + tab.id;
      var panelId = prefix + 'panel-' + tab.id;
      var btn = make('button', {
        type: 'button', role: 'tab', class: 'aurora-ribbon-tab' + (tab.contextual ? ' aurora-ribbon-tab-contextual' : ''), id: tabId, 'data-ribbon-tab': tab.id,
        'aria-controls': panelId, 'aria-selected': String(selected), tabindex: selected ? '0' : '-1',
        text: self.t(tab.label)
      });
      // No mousedown guard here: a tab is navigation, so a click should also move focus to it.
      btn.addEventListener('click', function () { self._selectRibbonTab(tab.id, false); });
      btn.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(tab), next = -1;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        self._selectRibbonTab(tabs[next].id, true);
      });
      tablist.appendChild(btn);

      var panel = make('div', {
        class: 'aurora-ribbon-panel', role: 'tabpanel', id: panelId, 'aria-labelledby': tabId,
        'data-ribbon-panel': tab.id
      });
      panel.hidden = !selected;
      var lastGroup = null, body = null;
      tab.commands.forEach(function (cmd) {
        var group = cmd.ribbonGroup || cmd.group;
        if (group !== lastGroup) {
          lastGroup = group;
          var label = self._groupLabel(group);
          body = make('div', { class: 'aurora-ribbon-group-body' });
          panel.appendChild(make('div', { class: 'aurora-ribbon-group', role: 'group', 'aria-label': label }, [
            body, make('span', { class: 'aurora-ribbon-group-label', text: label })
          ]));
        }
        var control = self._buildControl(cmd);
        if (control) body.appendChild(control);
      });
      // A group that does not fit on the first row moves into this button's flyout as a unit.
      var overflow = make('button', {
        type: 'button', class: 'aurora-btn aurora-ribbon-overflow', hidden: true,
        'aria-expanded': 'false', 'aria-label': self.t('ribbonMoreGroups')
      }, [make('span', { class: 'aurora-ribbon-overflow-label', text: self.t('ribbonOverflow') })]);
      overflow.addEventListener('mousedown', function (e) { e.preventDefault(); });
      overflow.addEventListener('click', function () { self._openRibbonOverflow(overflow); });
      panel.appendChild(overflow);
      panels.appendChild(panel);
    });
    tabbar.appendChild(tablist);
    var min = make('button', {
      type: 'button', class: 'aurora-btn aurora-ribbon-min',
      'aria-label': this.t('ribbonMinimize'), 'aria-expanded': String(!this._ribbonMinimized), 'data-tooltip': this.t('ribbonMinimize')
    }, [make('span', { class: 'aurora-ribbon-min-glyph', text: '▴' })]);
    min.addEventListener('mousedown', function (e) { e.preventDefault(); });
    min.addEventListener('click', function () { self._setRibbonMinimized(!self._ribbonMinimized); });
    tabbar.appendChild(min);
    var customize = make('button', {
      type: 'button', class: 'aurora-btn aurora-ribbon-customize',
      'aria-label': this.t('customizeRibbon'), 'data-tooltip': this.t('customizeRibbon'), 'aria-haspopup': 'dialog'
    }, [make('span', { class: 'aurora-ribbon-customize-glyph', text: '\u2699', 'aria-hidden': 'true' })]);
    customize.addEventListener('mousedown', function (e) { e.preventDefault(); });
    customize.addEventListener('click', function () { self.openRibbonCustomize(); });
    tabbar.appendChild(customize);
    this.toolbar.appendChild(tabbar);
    this.toolbar.appendChild(panels);
    this._setRibbonMinimized(!!this._ribbonMinimized, false);
    this._setupRibbonOverflow();
  };

  /** Small always-visible buttons above the tabs, like Office's Quick Access Toolbar. */
  P._buildRibbonQat = function (cfg) {
    var self = this;
    var custom = this._ribbonCustom && this._ribbonCustom.quickAccess;
    var names = Array.isArray(custom) ? custom.slice() : (cfg.quickAccess === false ? [] : (cfg.quickAccess || ['commandPalette', 'save', 'undo', 'redo']));
    if (!names.length) return null;
    var wrap = make('div', { class: 'aurora-ribbon-qat', role: 'toolbar', 'aria-label': this.t('ribbonQuickAccess') });
    names.forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd || self.features[name] === false || (!cmd.run && !cmd.popover)) return;
      var label = self.t(cmd.label || cmd.name);
      var icon = self._iconNode(cmd.icon || cmd.name);
      var btn = make('button', {
        type: 'button', class: 'aurora-btn aurora-qat-btn' + (icon ? ' has-icon' : ''), 'data-cmd': name,
        'aria-label': label, 'data-tooltip': label, title: label
      }, icon ? [icon] : [make('span', { class: 'aurora-icon aurora-icon-pending', 'aria-hidden': 'true' }),
        make('span', { class: 'aurora-qat-text', text: label })]);
      if (!icon) btn.setAttribute('data-icon-name', iconKey(cmd.icon || name));
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () { self._runCommand(cmd, btn); });
      wrap.appendChild(btn);
    });
    return wrap.children.length ? wrap : null;
  };

  /** Minimized ribbons keep the tabs and Quick Access but collapse every panel. */
  P._setRibbonMinimized = function (on, focus) {
    this._ribbonMinimized = !!on;
    if (this.toolbar) this.toolbar.classList.toggle('aurora-ribbon-minimized', this._ribbonMinimized);
    var btn = this.toolbar && this.toolbar.querySelector('.aurora-ribbon-min');
    if (btn) {
      var label = this.t(this._ribbonMinimized ? 'ribbonExpand' : 'ribbonMinimize');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-expanded', String(!this._ribbonMinimized));
      btn.setAttribute('data-tooltip', label);
      var glyph = btn.querySelector('.aurora-ribbon-min-glyph');
      if (glyph) glyph.textContent = this._ribbonMinimized ? '▾' : '▴';
    }
    if (focus && btn) btn.focus();
    this._saveUIState();
  };

  /**
   * Measures the actual rendered rows, not estimated widths: the last group moves to overflow
   * until the panel and its overflow button fit the row budget for this width. This is stable
   * through font loading, zoom and flex reflow, which a one-pass width estimate was not.
   */
  P._layoutRibbonPanel = function (panel, force) {
    if (!panel || panel.hidden || !panel.getBoundingClientRect().width) return;
    // A flyout has moved its groups out of the panel; measuring now would see a bar with nothing
    // to hide and fight the flyout's own layout.
    if (this._ribbonOverflowPanel === panel) return;
    var width = Math.round(panel.getBoundingClientRect().width);
    // The observer also fires for the height changes this method makes. Without this guard every
    // pass unhid and re-hid the same groups, so a phone-width panel oscillated between full and
    // collapsed height. Only a width change, or an explicit force after fonts or icons arrive,
    // needs a new measurement.
    if (!force && panel._auroraLayoutWidth === width) return;
    if (panel._auroraLayoutBusy) return;
    panel._auroraLayoutBusy = true;
    panel._auroraLayoutWidth = width;
    try {
      var groups = Array.prototype.slice.call(panel.querySelectorAll(':scope > .aurora-ribbon-group'));
      var overflow = panel.querySelector(':scope > .aurora-ribbon-overflow');
      if (!groups.length || !overflow) return;
      var id = panel.getAttribute('data-ribbon-panel');
      var store = this._ribbonHiddenGroups || (this._ribbonHiddenGroups = {});
      groups.forEach(function (g) { g.hidden = false; });
      overflow.hidden = true;
      var maxRows = window.matchMedia && window.matchMedia('(max-width: 640px)').matches ? 1 : 2;
      var rowCount = function (includeOverflow) {
        var tops = {};
        groups.forEach(function (g) { if (!g.hidden) tops[Math.round(g.getBoundingClientRect().top)] = true; });
        if (includeOverflow && !overflow.hidden) tops[Math.round(overflow.getBoundingClientRect().top)] = true;
        return Object.keys(tops).length;
      };
      if (rowCount(false) <= maxRows) {
        overflow.hidden = true;
        store[id] = [];
        return;
      }
      overflow.hidden = false;
      var hidden = [];
      for (var guard = 0; guard <= groups.length + 1; guard++) {
        if (rowCount(true) <= maxRows) break;
        var visible = groups.filter(function (g) { return !g.hidden; });
        if (!visible.length) break;
        // Hide the last group on the lowest row. If only the overflow button is on that row,
        // hide the last group on the row above so the button can move up.
        var tops = visible.map(function (g) { return Math.round(g.getBoundingClientRect().top); });
        var lowest = Math.max.apply(null, tops.concat([Math.round(overflow.getBoundingClientRect().top)]));
        var target = null;
        visible.forEach(function (g) { if (Math.round(g.getBoundingClientRect().top) === lowest) target = g; });
        if (!target) {
          var below = tops.filter(function (t) { return t < lowest; });
          var next = below.length ? Math.max.apply(null, below) : lowest;
          visible.forEach(function (g) { if (Math.round(g.getBoundingClientRect().top) === next) target = g; });
        }
        if (!target) break;
        target.hidden = true;
        hidden.push(target);
      }
      if (hidden.length) {
        // Keep the stored groups in document order for the flyout.
        hidden = groups.filter(function (g) { return g.hidden; });
        overflow.setAttribute('aria-label', this.t('ribbonMoreGroups') + ' (' + hidden.length + ')');
      } else {
        overflow.hidden = true;
      }
      store[id] = hidden;
      this._markTooltipEdges();
    } finally {
      panel._auroraLayoutBusy = false;
    }
  };

  P._layoutRibbonPanels = function (force) {
    var self = this;
    this.toolbar.querySelectorAll('.aurora-ribbon-panel').forEach(function (panel) { self._layoutRibbonPanel(panel, force); });
  };

  P._setupRibbonOverflow = function () {
    if (typeof ResizeObserver !== 'function') return;
    if (this._ribbonResizeObs) this._ribbonResizeObs.disconnect();
    var self = this;
    this._ribbonResizeObs = new ResizeObserver(function () {
      if (self._ribbonLayoutFrame) cancelAnimationFrame(self._ribbonLayoutFrame);
      self._ribbonLayoutFrame = requestAnimationFrame(function () {
        self._ribbonLayoutFrame = null;
        self._layoutRibbonPanels();
      });
    });
    this._ribbonResizeObs.observe(this.toolbar);
    this._ribbonResizeObs.observe(this.toolbar.querySelector('.aurora-ribbon-panels'));
    // Fonts change label widths without changing the panel width, which the width guard would
    // otherwise skip. Measure once more when they are ready.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { self._layoutRibbonPanels(true); });
    }
  };

  /** Opens the hidden groups in a flyout; they move back to the panel when it closes. */
  P._openRibbonOverflow = function (btn) {
    // A second click while this button's flyout is open closes it rather than opening an empty one.
    if (this._openPopover && this._openPopover.owner === btn) { this._closePopover(); return; }
    var panel = btn.parentNode;
    var id = panel.getAttribute('data-ribbon-panel');
    var groups = (this._ribbonHiddenGroups && this._ribbonHiddenGroups[id]) || [];
    if (!groups.length) return;
    var wrap = make('div', { class: 'aurora-ribbon-overflow-panel' });
    groups.forEach(function (group) { group.hidden = false; wrap.appendChild(group); });
    var self = this;
    this._ribbonOverflowPanel = panel;
    var owner = { label: 'ribbonMoreGroups', panelRole: 'group', onClose: function () {
      groups.forEach(function (group) { group.hidden = true; panel.insertBefore(group, btn); });
      self._ribbonHiddenGroups[id] = groups;
      self._ribbonOverflowPanel = null;
      // The panel is whole again; re-measure once so the flyout and the groups agree with the width.
      self._layoutRibbonPanel(panel, true);
    } };
    this._openPopover_(btn, wrap, owner);
  };

  P._loadPersistedUI = function () {
    var cfg = this._ribbonConfig();
    this._ribbonMinimized = !!cfg.minimized;
    this._ribbonContextId = this._ribbonContext ? this._ribbonContext() : null;
    this._ribbonCustom = null;
    if (this.options.persistUI) {
      try {
        var raw = window.localStorage.getItem(this._prefsKey());
        var stored = raw ? JSON.parse(raw) : null;
        if (stored && stored.tab) this._ribbonTab = stored.tab;
        if (stored && stored.minimized !== undefined) this._ribbonMinimized = !!stored.minimized;
        if (stored && stored.pinned !== undefined) this._tbPinned = !!stored.pinned;
        if (stored && stored.theme) this.setTheme(stored.theme);
        if (stored && (Array.isArray(stored.quickAccess) || Array.isArray(stored.hiddenTabs))) {
          this._ribbonCustom = {
            quickAccess: Array.isArray(stored.quickAccess) ? stored.quickAccess.slice() : null,
            hiddenTabs: (stored.hiddenTabs || []).slice()
          };
        }
        if (stored && (Array.isArray(stored.toolbarOrder) || Array.isArray(stored.toolbarHidden))) {
          this._toolbarCustom = { order: stored.toolbarOrder || [], hidden: stored.toolbarHidden || [] };
        }
      } catch (e) { /* storage can be disabled; the editor still works */ }
    }
    if (cfg.autoMinimize && this._ribbonOn() && window.matchMedia && window.matchMedia('(max-width: 640px)').matches && !(this._ribbonCustom && this._ribbonCustom.expanded)) this._ribbonMinimized = true;
  };

  P._prefsKey = function () {
    return 'aurora-docs:ui:' + (this.options.id || this.container.id || 'editor');
  };

  P.getUIState = function () {
    var custom = this._ribbonCustom || {};
    // A contextual tab only exists while its context does, so it is never the tab to restore.
    var tab = this._ribbonContextId && this._ribbonTab === this._ribbonContextId ? this._ribbonPrevTab : this._ribbonTab;
    var toolbarCustom = this._toolbarCustom || {};
    return { tab: tab || null, minimized: !!this._ribbonMinimized, pinned: !!this._tbPinned, theme: this.options.theme || 'light', quickAccess: Array.isArray(custom.quickAccess) ? custom.quickAccess.slice() : null, hiddenTabs: custom.hiddenTabs || [], toolbarOrder: toolbarCustom.order || [], toolbarHidden: toolbarCustom.hidden || [] };
  };

  P.setUIState = function (state) {
    if (!state) return this;
    if (state.tab) this._ribbonTab = state.tab;
    if (Array.isArray(state.quickAccess)) this._ribbonCustom = { quickAccess: state.quickAccess.slice(), hiddenTabs: (state.hiddenTabs || []).slice() };
    else if (Array.isArray(state.hiddenTabs)) this._ribbonCustom = { quickAccess: (this._ribbonCustom && this._ribbonCustom.quickAccess) || null, hiddenTabs: state.hiddenTabs.slice() };
    if (state.theme) this.setTheme(state.theme);
    if (Array.isArray(state.toolbarOrder) || Array.isArray(state.toolbarHidden)) {
      this._toolbarCustom = { order: state.toolbarOrder || [], hidden: state.toolbarHidden || [] };
      this._renderToolbar();
    }
    if (state.minimized !== undefined) this._setRibbonMinimized(!!state.minimized);
    if (state.pinned !== undefined && this.toolbar) {
      this._tbPinned = !!state.pinned;
      this.toolbar.classList.toggle('aurora-tb-pinned', this._tbPinned);
      this.toolbar.classList.toggle('aurora-tb-show', this._tbPinned);
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (pin) pin.setAttribute('aria-pressed', String(this._tbPinned));
    }
    if (this._ribbonOn()) this._renderToolbar();
    this._saveUIState();
    return this;
  };

  P._saveUIState = function () {
    if (!this.options.persistUI) return;
    try { window.localStorage.setItem(this._prefsKey(), JSON.stringify(this.getUIState())); } catch (e) { /* ignore */ }
  };

  /** Switches tabs. Called by a click or an arrow key; focus follows only for keyboard use. */
  P._selectRibbonTab = function (id, focus) {
    this._ribbonTab = id;
    if (this._ribbonMinimized) this._setRibbonMinimized(false);
    this._saveUIState();
    var tabs = this.toolbar.querySelectorAll('.aurora-ribbon-tab');
    var panels = this.toolbar.querySelectorAll('.aurora-ribbon-panel');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-ribbon-tab') === id;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].tabIndex = on ? 0 : -1;
      if (on && focus) tabs[i].focus();
    }
    for (var j = 0; j < panels.length; j++) panels[j].hidden = panels[j].getAttribute('data-ribbon-panel') !== id;
    this._layoutRibbonPanel(this.toolbar.querySelector('[data-ribbon-panel="' + id + '"]'), true);
  };

  /** Office-style Alt key tips: badges over tabs and the active panel; type the letter to run. */
  P._setupKeyTips = function () {
    if (!this._ribbonOn()) return;
    var self = this;
    this._keyTipHandler = function (e) {
      var inside = self.root && (self.root.contains(document.activeElement) || self.toolbar.contains(document.activeElement));
      if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey && !e.shiftKey && inside) {
        e.preventDefault();
        self._toggleKeyTips();
        return;
      }
      if (!self._keyTipsOn) return;
      if (e.key === 'Escape') { e.preventDefault(); self._hideKeyTips(); return; }
      if (e.key && e.key.length === 1 && self._keyTipMap[e.key.toUpperCase()]) {
        e.preventDefault();
        var run = self._keyTipMap[e.key.toUpperCase()];
        self._hideKeyTips();
        run();
      }
    };
    document.addEventListener('keydown', this._keyTipHandler, true);
    this.on('destroy', function () { document.removeEventListener('keydown', self._keyTipHandler, true); });
  };

  P._uniqueKey = function (text, used) {
    var letters = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (var i = 0; i < letters.length; i++) if (!used[letters.charAt(i)]) return letters.charAt(i);
    for (var n = 1; n < 36; n++) { var c = n < 10 ? String(n) : String.fromCharCode(55 + n); if (!used[c]) return c; }
    return '';
  };

  P._toggleKeyTips = function () { if (this._keyTipsOn) this._hideKeyTips(); else this._showKeyTips(); };

  P._showKeyTips = function () {
    this._hideKeyTips();
    var self = this;
    var used = {}, map = {};
    var tip = function (el, text, run) {
      var key = self._uniqueKey(text, used);
      if (!key) return;
      used[key] = true;
      el.appendChild(make('span', { class: 'aurora-keytip', 'aria-hidden': 'true', text: key }));
      map[key] = run;
    };
    this.toolbar.querySelectorAll('.aurora-ribbon-tab').forEach(function (tab) {
      if (!tab.hidden) tip(tab, tab.textContent, function () { self._selectRibbonTab(tab.getAttribute('data-ribbon-tab'), true); self._showKeyTips(); });
    });
    this.toolbar.querySelectorAll('.aurora-ribbon-panel:not([hidden]) [data-cmd]').forEach(function (btn) {
      var cmd = btn.hidden || btn.disabled ? null : self.commands.get(btn.getAttribute('data-cmd'));
      if (cmd) tip(btn, self.t(btn.getAttribute('aria-label') || cmd.label || cmd.name), function () { self._runCommand(cmd, btn); });
    });
    this._keyTipMap = map;
    this._keyTipsOn = true;
    this.toolbar.classList.add('aurora-keytips-on');
  };

  P._hideKeyTips = function () {
    this._keyTipsOn = false;
    this._keyTipMap = {};
    if (!this.toolbar) return;
    this.toolbar.classList.remove('aurora-keytips-on');
    this.toolbar.querySelectorAll('.aurora-keytip').forEach(function (b) { b.remove(); });
  };

  /** End-user ribbon customization: Quick Access membership/order and visible tabs. */
  P.openRibbonCustomize = function () {
    this._setupRibbonCustomize();   // registers the dialog once; later calls are a no-op
    this.openModal('ribbon-customize', { title: 'customizeRibbon' });
  };

  P._setupRibbonCustomize = function () {
    if (!this._ribbonOn() || this._ribbonCustomizeModal) return;
    this._ribbonCustomizeModal = true;
    var self = this;
    this.registerModal('ribbon-customize', function (api) {
      var cfg = self._ribbonConfig();
      var allTabs;
      var savedCustom = self._ribbonCustom;
      self._ribbonCustom = null;
      allTabs = self._ribbonTabs().filter(function (t) { return !t.contextual; });
      self._ribbonCustom = savedCustom;
      var allCommands = [];
      self.commands.forEach(function (cmd) {
        if (self.features[cmd.name] === false || cmd.contextual || (typeof cmd.run !== 'function' && typeof cmd.popover !== 'function')) return;
        allCommands.push(cmd);
      });
      var defaults = Array.isArray(cfg.quickAccess) ? cfg.quickAccess.slice() : ['commandPalette', 'save', 'undo', 'redo'];
      var state = {
        qat: ((self._ribbonCustom && self._ribbonCustom.quickAccess) || defaults).slice(),
        hidden: ((self._ribbonCustom && self._ribbonCustom.hiddenTabs) || []).slice()
      };
      var qatList = make('div', { class: 'aurora-custom-list', role: 'group', 'aria-label': self.t('quickAccess') });
      var tabsList = make('div', { class: 'aurora-custom-list', role: 'group', 'aria-label': self.t('customizeTabs') });
      function draw() {
        qatList.textContent = '';
        state.qat.forEach(function (name, i) {
          var cmd = self.commands.get(name);
          if (!cmd) return;
          var row = make('div', { class: 'aurora-custom-row' }, [
            make('span', { class: 'aurora-custom-name', text: self.t(cmd.label || cmd.name) }),
            make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveUp'), text: '↑', disabled: i === 0 }),
            make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveDown'), text: '↓', disabled: i === state.qat.length - 1 }),
            make('button', { type: 'button', class: 'aurora-custom-remove', 'aria-label': self.t('remove'), text: '×' })
          ]);
          row.querySelectorAll('button')[0].addEventListener('click', function () { state.qat.splice(i - 1, 0, state.qat.splice(i, 1)[0]); draw(); });
          row.querySelectorAll('button')[1].addEventListener('click', function () { state.qat.splice(i + 1, 0, state.qat.splice(i, 1)[0]); draw(); });
          row.querySelectorAll('button')[2].addEventListener('click', function () { state.qat.splice(i, 1); draw(); });
          qatList.appendChild(row);
        });
        tabsList.textContent = '';
        allTabs.forEach(function (tab) {
          var cb = make('input', { type: 'checkbox' });
          cb.checked = state.hidden.indexOf(tab.id) < 0;
          cb.addEventListener('change', function () {
            var at = state.hidden.indexOf(tab.id);
            if (!cb.checked && at < 0) state.hidden.push(tab.id);
            if (cb.checked && at >= 0) state.hidden.splice(at, 1);
          });
          tabsList.appendChild(make('label', { class: 'aurora-custom-check' }, [cb, make('span', { text: self.t(tab.label) })]));
        });
      }
      var add = make('select', { class: 'aurora-custom-add', 'aria-label': self.t('addQuickAccess') });
      var fillAdd = function () {
        AuroraDocs.setHTML(add, '');
        add.appendChild(make('option', { value: '', text: self.t('addQuickAccess') }));
        allCommands.forEach(function (cmd) {
          if (state.qat.indexOf(cmd.name) < 0) add.appendChild(make('option', { value: cmd.name, text: self.t(cmd.label || cmd.name) }));
        });
      };
      fillAdd();
      add.addEventListener('change', function () { if (add.value) { state.qat.push(add.value); draw(); } });
      draw();
      api.body.appendChild(make('p', { class: 'aurora-custom-hint', text: self.t('customizeRibbonHint') }));
      api.body.appendChild(make('h4', { text: self.t('quickAccess') }));
      api.body.appendChild(qatList);
      api.body.appendChild(add);
      api.body.appendChild(make('h4', { text: self.t('customizeTabs') }));
      api.body.appendChild(tabsList);
      var apply = make('button', { type: 'button', class: 'aurora-primary', text: self.t('apply') });
      var reset = make('button', { type: 'button', text: self.t('reset') });
      apply.addEventListener('click', function () {
        self._ribbonCustom = { quickAccess: state.qat.slice(), hiddenTabs: state.hidden.slice() };
        self._renderToolbar(); self._saveUIState(); api.close();
      });
      reset.addEventListener('click', function () {
        self._ribbonCustom = null;
        state.qat = defaults.slice(); state.hidden = [];
        fillAdd();
        draw();
      });
      api.foot.appendChild(reset); api.foot.appendChild(apply);
    });
  };

  /** The toolbar option as groups of command names, or null for the default bar order. */
  P._toolbarGroups = function () {
    var def = this.options.toolbar;
    if (!Array.isArray(def)) return null;
    var groups = [];
    var flat = null;
    def.forEach(function (entry) {
      if (Array.isArray(entry)) {
        flat = null;
        if (entry.length) groups.push(entry.slice());
      } else if (typeof entry === 'string' && entry) {
        // Top-level names sit together in one group; a nested array starts a new group.
        if (!flat) { flat = []; groups.push(flat); }
        flat.push(entry);
      }
    });
    return groups;
  };

  // The flat bar's built-in order. Commands are registered in shortcut/ribbon order, which is not
  // the order a reader scans a toolbar in, so the default bar names its groups explicitly. A command
  // added by a plugin (not listed here) is appended after these groups. `defaultToolbar: false`
  // keeps a core command out of the flat bar while leaving it in the ribbon, menus and shortcuts.
  var DEFAULT_TOOLBAR = [
    ['save'],
    ['undo', 'redo'],
    ['bold', 'italic', 'underline', 'strike', 'sub', 'hr', 'pageBreak', 'sup', 'blockType',
      'codeBlock', 'quote', 'font', 'fontSize', 'foreColor', 'backColor', 'clear'],
    ['ul', 'ol', 'indent', 'outdent', 'justify'],
    ['table', 'image', 'link', 'video', 'audio'],
    ['code', 'fullscreen', 'print', 'readOnly'],
    ['commandPalette', 'help', 'about']
  ];

  var FLAT_GROUP_LABELS = {
    save: 'groupFile', undo: 'groupHistory', bold: 'groupInline', ul: 'groupLists',
    table: 'groupInsert', code: 'groupView', commandPalette: 'groupAbout', plugin: 'groupPlugins'
  };

  /** The group caption for a flat group; the first command names an unknown group. */
  P._flatGroupLabel = function (id) {
    var key = FLAT_GROUP_LABELS[id];
    if (key) return this.t(key);
    var cmd = this.commands.get(id);
    return this._groupLabel(cmd && cmd.group || id);
  };

  /** The built-in groups after the user's saved order and hidden commands, with plugin placement applied. */
  P._flatLayout = function (ignoreCustom) {
    var self = this;
    var groups = DEFAULT_TOOLBAR.map(function (names) { return { id: names[0], names: names.slice() }; });
    var custom = ignoreCustom ? null : this._toolbarCustom;
    if (custom && Array.isArray(custom.order) && custom.order.length) {
      var byId = {};
      groups.forEach(function (g) { byId[g.id] = g; });
      var ordered = [];
      custom.order.forEach(function (id) { if (byId[id]) { ordered.push(byId[id]); delete byId[id]; } });
      groups.forEach(function (g) { if (byId[g.id]) ordered.push(g); });
      groups = ordered;
    }
    var hidden = custom && Array.isArray(custom.hidden) ? custom.hidden : [];
    var builtIn = {};
    groups.forEach(function (g) { g.names.forEach(function (n) { builtIn[n] = true; }); });
    groups = groups.map(function (g) {
      return { id: g.id, names: g.names.filter(function (n) {
        var c = self.commands.get(n);
        return hidden.indexOf(n) < 0 && (!c || c.defaultToolbar !== false);
      }) };
    });
    var listed = {};
    groups.forEach(function (g) { g.names.forEach(function (n) { listed[n] = true; }); });
    // With icons the grouped menus are not drawn as a text menubar, so the bar has to carry them
    // itself; a text toolbar renders them in its own row and they are left out here.
    if (this.options.toolbarStyle !== 'text') {
      var menus = [];
      this.commands.forEach(function (cmd) {
        if (cmd.group !== 'menus' || cmd.hidden || self.features[cmd.name] === false || !self._menuHasItems(cmd)) return;
        menus.push(cmd.name);
        listed[cmd.name] = true;
      });
      if (menus.length) groups.unshift({ id: 'menus', names: menus });
    }
    var extras = [];
    var find = function (name) {
      for (var i = 0; i < groups.length; i++) if (groups[i].names.indexOf(name) >= 0) return groups[i];
      return null;
    };
    this.commands.forEach(function (cmd) {
      if (listed[cmd.name] || builtIn[cmd.name] || hidden.indexOf(cmd.name) >= 0 || cmd.group === 'menus'
        || cmd.defaultToolbar === false || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
      var target = null, at = -1;
      if (cmd.toolbarAfter) { target = find(cmd.toolbarAfter); if (target) at = target.names.indexOf(cmd.toolbarAfter) + 1; }
      else if (cmd.toolbarBefore) { target = find(cmd.toolbarBefore); if (target) at = target.names.indexOf(cmd.toolbarBefore); }
      else if (cmd.toolbarGroup) {
        target = groups.filter(function (g) {
          return g.names.some(function (n) { var c = self.commands.get(n); return c && (c.group === cmd.toolbarGroup || n === cmd.toolbarGroup); });
        })[0] || null;
        if (target) {
          at = target.names.length;
          var order = cmd.toolbarOrder === undefined ? 50 : cmd.toolbarOrder;
          target.names.forEach(function (n, i) {
            var c = self.commands.get(n);
            if (c && (c.toolbarOrder === undefined ? 50 : c.toolbarOrder) > order && at === target.names.length) at = i;
          });
        }
      }
      if (!target) { extras.push(cmd.name); listed[cmd.name] = true; return; }
      if (target.names.indexOf(cmd.name) < 0) target.names.splice(at < 0 ? target.names.length : at, 0, cmd.name);
      listed[cmd.name] = true;
    });
    if (extras.length) groups.push({ id: 'plugin', names: extras });
    return groups.filter(function (g) { return g.names.length; });
  };

  /** Visible controls in visual order, used by the roving tab stop and the overflow measurer. */
  P._visibleToolbarButtons = function () {
    if (!this.toolbar) return [];
    return Array.prototype.filter.call(this.toolbar.querySelectorAll('[data-cmd], .aurora-toolbar-more'), function (b) {
      return !b.hidden && !b.closest('[hidden]') && !b.disabled && b.getClientRects().length > 0;
    });
  };

  P._initRoving = function () {
    if (!this._flatGroups || this._ribbonOn()) return;
    var list = this._visibleToolbarButtons().filter(function (b) { return !b.classList.contains('aurora-menubtn'); });
    list.forEach(function (b, i) { b.tabIndex = i === 0 ? 0 : -1; });
  };

  P._initToolbarKeys = function () {
    if (this._toolbarKeysBound) return;
    this._toolbarKeysBound = true;
    var self = this;
    this.toolbar.addEventListener('focusin', function (e) {
      var b = e.target.closest && e.target.closest('[data-cmd], .aurora-toolbar-more');
      if (!b) return;
      self._visibleToolbarButtons().forEach(function (x) { x.tabIndex = x === b ? 0 : -1; });
    });
    this.toolbar.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest && e.target.closest('.aurora-menubtn')) return;   // the menu bar has its own keys
      var btn = e.target.closest && e.target.closest('[data-cmd], .aurora-toolbar-more');
      if (!btn) return;
      var keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (keys.indexOf(e.key) < 0) return;
      var list = self._visibleToolbarButtons();
      var i = list.indexOf(btn);
      if (i < 0) return;
      var next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1
        : (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? (i + 1) % list.length
          : (i - 1 + list.length) % list.length;
      e.preventDefault();
      list.forEach(function (b, j) { b.tabIndex = j === next ? 0 : -1; });
      list[next].focus();
    });
  };

  /** Folds trailing commands into a More menu when the flat bar would take too many rows. */
  P._layoutFlatToolbar = function () {
    if (this._ribbonOn() || !this._flatGroups || !this._flatMore || this._toolbarGroups() || this.options.toolbarOverflow === 'wrap') return;
    // A capped side toolbar scrolls vertically; folding it by horizontal row count hid almost
    // every command behind More instead of letting the column scroll.
    if (this.options.placement === 'left' || this.options.placement === 'right') return;
    var width = this.toolbar.clientWidth;
    var maxRows = width && width <= 520 ? 1 : width && width <= 900 ? 2 : 0;
    this._flatGroups.forEach(function (g) {
      g.el.hidden = false;
      g.nodes.forEach(function (n) { n.hidden = false; });
      if (g.sep) g.sep.hidden = false;
    });
    // The More button takes a place on the row it joins, so the fold counts it from the start;
    // adding it after the loop was what made a one-row phone bar wrap to two. A text menu bar is a
    // band of its own (`width: 100%`) that cannot share that row, so with one the bar keeps the
    // older order: fold the commands first, then show More.
    var menubar = this.toolbar.querySelector('.aurora-menubar');
    this._flatMore.hidden = !!menubar;
    this._flatHidden = [];
    if (!maxRows) { this._flatMore.hidden = true; this._initRoving(); return; }
    var self = this;
    var rows = function () {
      var tops = {};
      self._visibleToolbarButtons().forEach(function (b) { tops[Math.round(b.getBoundingClientRect().top)] = true; });
      return Object.keys(tops).length;
    };
    while (rows() > maxRows) {
      var list = this._visibleToolbarButtons().filter(function (b) { return b !== self._flatMore; });
      if (!list.length) break;
      var last = list[list.length - 1];
      last.hidden = true;
      this._flatHidden.unshift(last.getAttribute('data-cmd'));
      var seen = false;
      this._flatGroups.forEach(function (g) {
        var any = g.nodes.some(function (n) { return !n.hidden; });
        g.el.hidden = !any;
        if (g.sep) g.sep.hidden = !any || !seen;
        if (any) seen = true;
      });
    }
    if (!this._flatHidden.length) { this._flatMore.hidden = true; this._initRoving(); return; }
    this._flatMore.hidden = false;
    this._flatMore.setAttribute('aria-label', this.t('toolbarMore') + ' (' + this._flatHidden.length + ')');
    this.toolbar.appendChild(this._flatMore);
    this._initRoving();
  };

  P._openToolbarMore = function () {
    var self = this;
    // Mirror the hidden bar buttons so a folded command keeps its icon, disabled state and active look.
    var hidden = {};
    Array.prototype.forEach.call(this.toolbar.querySelectorAll('[data-cmd]'), function (node) {
      hidden[node.getAttribute('data-cmd')] = node;
    });
    var box = make('div', { class: 'aurora-more-menu', role: 'menu', 'aria-label': this.t('toolbarMore') });
    this._flatHidden.forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd) return;
      var sc = self._shortcutFor(cmd);
      var ref = hidden[name];
      var iconName = cmd.icon || cmd.name;
      var iconWrap = make('span', { class: 'aurora-more-icon', 'aria-hidden': 'true' });
      var icon = self._iconNode(iconName);
      if (icon) iconWrap.appendChild(icon);
      else iconWrap.setAttribute('data-icon-name', iconKey(iconName));
      var b = make('button', { type: 'button', class: 'aurora-more-item', role: 'menuitem', 'data-cmd': cmd.name }, [
        iconWrap,
        make('span', { class: 'aurora-more-label', text: self.t(cmd.label || cmd.name) })
      ]);
      if (ref && ref.disabled) b.disabled = true;
      if (ref && ref.getAttribute('aria-pressed') === 'true') {
        b.classList.add('is-active');
        b.setAttribute('aria-current', 'true');
      }
      if (sc) b.appendChild(make('kbd', { text: self._shortcutLabel(sc) }));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        self._closePopover();
        // The item left with the menu; put focus on the More button before the command runs so a
        // command that does not move focus itself keeps a keyboard stop. Dialogs and panels that
        // move focus take over from here.
        if (self._flatMore && self._flatMore.focus) self._flatMore.focus({ preventScroll: true });
        self._runCommand(cmd, self._flatMore);
      });
      box.appendChild(b);
    });
    this._openPopover_(this._flatMore, box, { name: 'toolbarMore', panelRole: 'menu' });
    this._hydrateIcons([box]);
  };

  P.openToolbarCustomize = function () {
    if (!this._modalBuildersInit && !this._modalBuilders) { this.notify('Customize toolbar is unavailable', 'error'); return null; }
    if (this._modalBuildersInit) this._modalBuildersInit();
    var self = this;
    if (!this._modalBuilders.toolbarCustomize) {
      this.registerModal('toolbarCustomize', function (api) {
        var base = self._flatLayout(true).map(function (g) {
          return { id: g.id, names: g.names.filter(function (n) { var c = self.commands.get(n); return !!c && !c.hidden && c.defaultToolbar !== false && self.features[n] !== false; }) };
        }).filter(function (g) { return g.names.length; });
        var saved = self._toolbarCustom || {};
        var order = Array.isArray(saved.order) && saved.order.length ? saved.order.slice() : base.map(function (g) { return g.id; });
        base.forEach(function (g) { if (order.indexOf(g.id) < 0) order.push(g.id); });
        var hidden = Array.isArray(saved.hidden) ? saved.hidden.slice() : [];
        var list = make('div', { class: 'aurora-custom-groups' });
        api.body.appendChild(make('p', { class: 'aurora-custom-hint', text: self.t('customizeToolbarHint') }));
        api.body.appendChild(list);
        var draw = function () {
          list.textContent = '';
          order.forEach(function (id, gi) {
            var group = base.filter(function (g) { return g.id === id; })[0];
            if (!group) return;
            var head = make('div', { class: 'aurora-custom-head' }, [
              make('strong', { text: self._flatGroupLabel(id) }),
              make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveUp'), text: '↑', disabled: gi === 0 }),
              make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveDown'), text: '↓', disabled: gi === order.length - 1 })
            ]);
            head.querySelectorAll('button')[0].addEventListener('click', function () { order.splice(gi - 1, 0, order.splice(gi, 1)[0]); draw(); });
            head.querySelectorAll('button')[1].addEventListener('click', function () { order.splice(gi + 1, 0, order.splice(gi, 1)[0]); draw(); });
            var section = make('section', { class: 'aurora-custom-group' }, [head]);
            group.names.forEach(function (name) {
              var cmd = self.commands.get(name);
              if (!cmd) return;
              var cb = make('input', { type: 'checkbox' });
              cb.checked = hidden.indexOf(name) < 0;
              cb.addEventListener('change', function () {
                var at = hidden.indexOf(name);
                if (cb.checked && at >= 0) hidden.splice(at, 1);
                if (!cb.checked && at < 0) hidden.push(name);
              });
              section.appendChild(make('label', { class: 'aurora-custom-check' }, [cb, make('span', { text: self.t(cmd.label || cmd.name) })]));
            });
            list.appendChild(section);
          });
        };
        draw();
        var apply = make('button', { type: 'button', class: 'aurora-primary', text: self.t('apply') });
        apply.addEventListener('click', function () {
          self._toolbarCustom = { order: order.slice(), hidden: hidden.slice() };
          self._renderToolbar(); self._saveUIState(); api.close();
        });
        var reset = make('button', { type: 'button', text: self.t('reset') });
        reset.addEventListener('click', function () {
          self._toolbarCustom = null; self._renderToolbar(); self._saveUIState(); api.close();
        });
        api.foot.appendChild(reset); api.foot.appendChild(apply);
      });
    }
    return this.openModal('toolbarCustomize');
  };

  P._resetToolbar = function () {
    this._toolbarCustom = null;
    this._renderToolbar();
    this._saveUIState();
    return this;
  };

  P._setupToolbarContext = function () {
    if (this._toolbarContextBound) return;
    this._toolbarContextBound = true;
    var self = this;
    this.toolbar.addEventListener('contextmenu', function (e) {
      if (e.target.closest && e.target.closest('[data-cmd]')) return;
      e.preventDefault();
      self.openContextMenu(e.clientX, e.clientY, [
        { label: self.t('customizeToolbar'), run: function () { self.openToolbarCustomize(); } },
        { label: self.t('resetToolbar'), run: function () { self._resetToolbar(); } }
      ]);
    });
  };

  /** The source/read-only chip and the code button's mode label. */
  P._updateToolbarMode = function () {
    if (!this.toolbar) return;
    var code = this.mode === 'code', ro = !!this._readOnly;
    this.toolbar.classList.toggle('aurora-mode-code', code);
    this.root.classList.toggle('aurora-readonly', ro);
    var chip = this.toolbar.querySelector('.aurora-mode-chip');
    if (!chip) {
      chip = make('span', { class: 'aurora-mode-chip', 'aria-live': 'polite' });
      this.toolbar.insertBefore(chip, this.toolbar.firstChild);
    }
    chip.hidden = !(code || ro);
    chip.textContent = code ? this.t('code') : ro ? this.t('readOnly') : '';
    var btn = this.toolbar.querySelector('[data-cmd="code"]');
    if (btn) {
      var label = code ? this.t('visualView') : this.t('code');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('data-tooltip', label);
    }
    this._updateButtonStates();
  };

  P._setSaveState = function (state) {
    this._saveState = state;
    this._syncSaveButton();
    clearTimeout(this._saveStateTimer);
    if (state === 'saved' || state === 'error') {
      var self = this;
      this._saveStateTimer = setTimeout(function () {
        if (self._saveState === state) { self._saveState = 'idle'; self._syncSaveButton(); }
      }, 2500);
    }
  };

  P._flashCommandError = function (btn) {
    if (!btn) return;
    btn.classList.add('aurora-cmd-error');
    setTimeout(function () { btn.classList.remove('aurora-cmd-error'); }, 1200);
  };

  /* ---------- toast notifications (options.toasts) ---------- */
  // The cards, the corner stacks and the cap live in the standalone project
  // project AuroraToasts. Each editor gets one manager, with its corner settings, theme, text
  // direction and close label; the core build carries the project too, so a page needs no extra
  // file beside it.

  // Editors keep errors until they are closed by default, while the standalone manager uses
  // 4000 ms for an omitted kind; fill in error: 0 for a map or for the default.
  function toastTimeOut(value) {
    if (typeof value === 'number') return value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (value.error !== undefined) return value;
      var copy = {};
      Object.keys(value).forEach(function (k) { copy[k] = value[k]; });
      copy.error = 0;
      return copy;
    }
    return { error: 0 };
  }

  function toastOptions(editor) {
    var cfg = editor.options.toasts;
    var value = cfg && typeof cfg === 'object' ? cfg : {};
    var labels = {
      close: editor.t('close'),
      retry: editor.t('toastRetry'), undo: editor.t('toastUndo'),
      loading: editor.t('toastLoading'), success: editor.t('toastSuccess'),
      error: editor.t('toastError'), count: editor.t('toastCount')
    };
    if (value.labels && typeof value.labels === 'object') {
      Object.keys(value.labels).forEach(function (k) { labels[k] = value.labels[k]; });
    }
    if (value.closeLabel != null && value.closeLabel !== '') labels.close = String(value.closeLabel);
    return {
      position: value.position, max: value.max, timeOut: toastTimeOut(value.timeOut),
      compact: value.compact, newestAtEdge: value.newestAtEdge,
      history: value.history,
      container: value.container,
      labels: labels,
      cardVars: editor._toastVars || {},
      onShow: value.onShow || null,
      onClose: value.onClose || null,
      theme: editor.themeName(),
      direction: editor.root && getComputedStyle(editor.root).direction === 'rtl' ? 'rtl' : '',
      focusTarget: function () {
        if (editor._destroyed) return null;
        return editor.mode === 'code' ? editor.sourceArea : editor.editable;
      }
    };
  }

  function releaseToastManager(editor) {
    var manager = editor._toastManager;
    if (!manager) return;
    editor._toastManager = null;
    editor._toastHub = '';
    if (typeof manager.release === 'function') manager.release();
    else manager.destroy();
  }

  function toastManager(editor) {
    if (editor._destroyed) return null;
    if (typeof AuroraToasts === 'undefined' || !AuroraToasts) return null;
    var cfg = editor.options.toasts;
    var value = cfg && typeof cfg === 'object' ? cfg : {};
    var hub = value.hub == null ? '' : String(value.hub);
    if (editor._toastManager && editor._toastHub !== hub) releaseToastManager(editor);
    if (!editor._toastManager) {
      var options = toastOptions(editor);
      var manager;
      if (hub) {
        options.hub = hub;
        manager = AuroraToasts.hub(options);
      } else {
        manager = AuroraToasts.create({});
        manager.configure(options);
      }
      editor._toastManager = manager;
      editor._toastHub = hub;
      if (!editor._toastLifecycle) {
        editor._toastLifecycle = true;
        var dirObserver = null;
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
          dirObserver = new MutationObserver(function (records) {
            if (editor._destroyed) return;
            // Card dir attributes are set by a repaint; only a page or editor dir change matters.
            for (var i = 0; i < records.length; i++) {
              var t = records[i].target;
              if (t && t.nodeType === 1 && !(t.classList && t.classList.contains('aurora-toast'))) {
                toastManager(editor);
                return;
              }
            }
          });
          dirObserver.observe(document.documentElement, {
            attributes: true, attributeFilter: ['dir'], subtree: true
          });
        }
        editor._toastDirObserver = dirObserver;
        editor.on('destroy', function () {
          if (editor._toastDirObserver) { editor._toastDirObserver.disconnect(); editor._toastDirObserver = null; }
          releaseToastManager(editor);
        });
      }
    }
    var current = editor._toastManager;
    // A shared hub keeps the options from its first caller; later editors add cards to it.
    if (!hub) current.configure(toastOptions(editor));
    if ((editor._toastPaused || (editor._modals && editor._modals.length)) && !current.held) current.hold();
    return current;
  }

  /**
   * Adds one corner toast through the standalone project. The look follows Toastr: a coloured
   * card, an icon, the message and a close button, stacked in the corner and gone after its
   * timeout. `0` keeps it until it is closed. No message is ever inserted as HTML.
   */
  P._showToast = function (message, type, timeout, tag, action, cardOptions) {
    if (this._destroyed) return null;
    var manager = toastManager(this);
    if (!manager) return null;
    return manager.show(message, type, timeout, tag, action, cardOptions);
  };

  var _origNotify = P.notify;
  /**
   * With `toasts` on, a message is a corner toast instead of text in the status bar. Without it the
   * status bar keeps the message, exactly as before, so nothing changes for a page that has not
   * asked for toasts. A destroyed editor drops the message either way: there is nothing to show it
   * on, and the status bar nodes are gone with the root.
   */
  P.notify = function (message, type, timeout, tag, action, cardOptions) {
    if (this._destroyed) return;
    if (this.options.toasts) return this._showToast(message, type, timeout, tag, action, cardOptions);
    return _origNotify.call(this, message, type, timeout);
  };

  /** Shows recent cards that left this editor, newest last. */
  P.toastHistory = function () {
    return this._toastManager ? this._toastManager.history() : [];
  };

  /** Clears the history list and returns how many records went. */
  P.clearToastHistory = function () {
    return this._toastManager ? this._toastManager.clearHistory() : 0;
  };

  /** Shows a card from the history list again and returns it. */
  P.replayToast = function (index) {
    return this._toastManager ? this._toastManager.replay(index) : null;
  };

  /** Runs a promise or function with a loading card, then a success or error card. */
  P.runWithToast = function (work, options) {
    if (this.options.toasts && !this._destroyed) {
      var manager = toastManager(this);
      if (manager) return manager.promise(work, options);
    }
    try { return Promise.resolve(typeof work === 'function' ? work() : work); }
    catch (err) { return Promise.reject(err); }
  };

  /**
   * Takes away every card of this editor at once and returns how many went, so a page that is done
   * with its messages does not have to wait for their timeouts or close them one by one.
   */
  P.clearToasts = function () {
    return this._toastManager ? this._toastManager.clear() : 0;
  };

  /**
   * Changes the toast options at run time and applies them to the cards already on the page. A
   * missing manager is made when toasts are on, and `container: null` returns the stacks to the body.
   */
  P.configureToasts = function (options) {
    if (this._destroyed) return this;
    if (options && typeof options === 'object') {
      var base = this.options.toasts && typeof this.options.toasts === 'object' ? this.options.toasts : {};
      this.options.toasts = Object.assign({}, base, options);
    }
    if (this.options.toasts) toastManager(this);
    return this;
  };

  /**
   * Takes away the card with this tag or element and returns true when one went, so a working card
   * can leave without a result.
   */
  P.closeToast = function (tag) {
    return this._toastManager ? this._toastManager.close(tag) : false;
  };

  /** Pauses the cards of this editor and any cards that come later, for a dialog or a page control. */
  P.pauseToasts = function () {
    this._toastPaused = true;
    if (this._toastManager) this._toastManager.hold();
    return true;
  };

  /** Lets the cards of this editor run again with the time that was left. */
  P.resumeToasts = function () {
    this._toastPaused = false;
    this._toastModalHold();
    return true;
  };

  /** Refreshes the toast look after a theme or direction change. */
  P._syncToastLook = function () {
    if (this._toastManager) toastManager(this);
  };

  /** Holds the editor's cards while one of its dialogs is open, and resumes them on close. */
  P._toastModalHold = function () {
    if (!this._toastManager) return;
    if ((this._modals && this._modals.length) || this._toastPaused) this._toastManager.hold();
    else this._toastManager.resume();
  };

  P._returnToolbarFocus = function () {
    var self = this;
    setTimeout(function () {
      if (self._destroyed || self._modals.length || self._openPopover || self._openMenu) return;
      if (self.mode === 'code') self._sourceFocus(); else self.editable.focus({ preventScroll: true });
    }, 0);
  };

  P._renderToolbar = function () {
    if (!this.toolbar) return;
    this._hideKeyTips();
    var self = this;
    // A markup profile can leave every ribbon tab empty (plain text turns the formatting commands
    // off). A ribbon with no tabs is chrome around nothing, so the surviving commands fall back to
    // the flat bar; `_ribbonEmpty` makes the checks below agree that this render is not a ribbon.
    this._ribbonEmpty = false;
    var ribbon = this._ribbonOn();
    var ribbonTabs = ribbon ? this._ribbonTabs() : null;
    if (ribbon && (!ribbonTabs || !ribbonTabs.length)) {
      this._ribbonEmpty = true;
      ribbon = false;
      ribbonTabs = null;
    }
    this.toolbar.textContent = '';
    this.toolbar.classList.toggle('aurora-ribbon', ribbon);
    this._flatGroups = null;
    this._flatMore = null;
    this._flatHidden = [];
    this._fontBtn = null;
    // Text menus (toolbarStyle: 'text') form one menu bar across the top. Everything else follows it.
    // The ribbon has its own tabs, so it ignores that style.
    var textMenus = !ribbon && this.options.toolbarMenus && this.options.toolbarStyle === 'text' ? make('div', { class: 'aurora-menubar', role: 'group', 'aria-label': this.t('menus') || 'Menus' }) : null;
    var textMenuCount = 0;
    if (ribbon) {
      this._renderRibbon(ribbonTabs);
    } else {
      var groups = this._toolbarGroups();
      if (groups) {
        var shown = 0;
        var seen = Object.create(null);
        groups.forEach(function (names) {
          var nodes = [];
          names.forEach(function (name) {
            var cmd = self.commands.get(name);
            // Unknown, hidden, contextual and disabled commands are skipped, and a name listed
            // twice keeps its first place only.
            if (!cmd || seen[name] || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
            seen[name] = true;
            var node = self._buildControl(cmd);
            if (node) nodes.push(node);
          });
          if (!nodes.length) return;
          if (shown++) self.toolbar.appendChild(make('span', { class: 'aurora-sep', role: 'separator' }));
          nodes.forEach(function (node) { self.toolbar.appendChild(node); });
        });
      } else {
        shown = 0;
        this._flatGroups = [];
        var layout = this._flatLayout();
        layout.forEach(function (entry) {
          var group = make('div', { class: 'aurora-toolbar-group', role: 'group' });
          group.setAttribute('aria-label', self._flatGroupLabel(entry.id));
          var nodes = [];
          entry.names.forEach(function (name) {
            var cmd = self.commands.get(name);
            if (!cmd || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
            var node = self._buildControl(cmd);
            if (node) { group.appendChild(node); nodes.push(node); }
          });
          if (!nodes.length) return;
          var sep = null;
          if (shown++) {
            sep = make('span', { class: 'aurora-sep', role: 'separator' });
            self.toolbar.appendChild(sep);
          }
          self.toolbar.appendChild(group);
          self._flatGroups.push({ el: group, nodes: nodes, sep: sep });
        });
        // Text menus are a separate row; their commands must not also appear as icon buttons.
        if (textMenus) {
          this.commands.forEach(function (cmd) {
            if (cmd.group !== 'menus' || cmd.hidden || self.features[cmd.name] === false) return;
            // A menu whose members the profile turned off would open onto nothing: leave it out.
            if (!self._menuHasItems(cmd)) return;
            var mb = self._buildControl(cmd);
            if (mb) { textMenus.appendChild(mb); textMenuCount++; }
          });
          if (textMenuCount) self.toolbar.insertBefore(textMenus, self.toolbar.firstChild);
        }
        if (!this._toolbarGroups()) {
          this._flatMore = make('button', {
            type: 'button', class: 'aurora-btn aurora-toolbar-more', hidden: true,
            'data-tooltip': this.t('toolbarMore'), 'aria-label': this.t('toolbarMore'),
            'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-disabled': 'false'
          }, [make('span', { class: 'aurora-btn-text', text: '⋯' })]);
          this._flatMore.addEventListener('mousedown', function (e) { e.preventDefault(); });
          this._flatMore.addEventListener('click', function (e) { e.stopPropagation(); self._openToolbarMore(); });
          this.toolbar.appendChild(this._flatMore);
        }
      }
    }
    // The auto-hide pin is rebuilt with the toolbar, since rendering clears it. A locked editor
    // has no pin: its toolbar stays hidden and cannot be opened.
    if (this.options.autoHideToolbar && !this._locked) this._appendAutoHidePin();
    // Fullscreen on a phone keeps its own grip button across a render (extras owns the fold).
    if (this._fsToolbarFolded && this._appendFoldGrip) this._appendFoldGrip();
    this._applyMobileToolbar();
    this._updateButtonStates();
    this._updateFontIndicator();
    this._syncSaveButton();
    this._markTooltipEdges();
    this._initToolbarKeys();
    this._updateToolbarMode();
    this._layoutFlatToolbar();
    this._initRoving();
    this._setupToolbarContext();
    // Fetch only the icons this render could not draw, then fill those controls in place.
    this._hydrateIcons([this.toolbar, this._contextBar, this._selectionBar]);
  };

  /** Buttons in the right half of the toolbar get tooltips anchored to their right edge, so they stay on screen. */
  P._markTooltipEdges = function () {
    if (!this.toolbar) return;
    var tb = this.toolbar.getBoundingClientRect();
    var mid = tb.left + tb.width / 2;
    this.toolbar.querySelectorAll('[data-tooltip]').forEach(function (btn) {
      var r = btn.getBoundingClientRect();
      btn.classList.toggle('aurora-tip-end', r.width > 0 && r.left > mid);
    });
  };

  P._buildControl = function (cmd) {
    var self = this;
    var label = this.t(cmd.label || cmd.name);
    var ribbon = this._ribbonOn();
    if (!ribbon && this.options.toolbarStyle === 'text' && cmd.accessKey && cmd.type === 'popover') return this._buildTextMenu(cmd, label);
    var sc = this._shortcutFor(cmd);
    var tip = sc ? label + ' (' + this._shortcutLabel(sc) + ')' : label;
    // A command may name its icon file with an `icon` field; otherwise the command's own name is used.
    var iconName = cmd.icon || cmd.name;
    var icon = this._iconNode(iconName);
    // A missing icon is marked, not fetched here: _hydrateIcons loads the marked set and fills
    // the control in, so drawing the bar never waits for the network.
    var iconKeyName = iconKey(iconName);
    var content = [];
    if (icon) content.push(icon);
    // A control drawn before its icon arrives reserves the icon's box, so the bar keeps its layout
    // when the artwork lands instead of reflowing under the pointer.
    else content.push(make('span', { class: 'aurora-icon aurora-icon-pending', 'aria-hidden': 'true' }));
    if (cmd.text) content.push(make('span', { class: 'aurora-btn-text', text: this.t(cmd.text) }));
    else if (!icon) content.push(make('span', { class: 'aurora-btn-text aurora-pending-text', text: label }));

    if (cmd.type === 'button' || !cmd.type) {
      // Ribbon buttons are large: icon above a short label, as in Office 2007.
      if (ribbon && icon && !cmd.text) content.push(make('span', { class: 'aurora-btn-label', text: label }));
      var btn = make('button', {
        type: 'button', class: 'aurora-btn' + (icon ? ' has-icon' : '') + (ribbon ? ' aurora-ribbon-big' : ''), 'data-cmd': cmd.name,
        'data-tooltip': tip, 'aria-label': label, 'aria-disabled': 'false', tabindex: '0'
      }, content);
      if (!icon) btn.setAttribute('data-icon-name', iconKeyName);
      if (sc) btn.setAttribute('aria-keyshortcuts', this._ariaKeys(sc));
      if (cmd.active) btn.setAttribute('aria-pressed', 'false');
      // Hovering or focusing Insert table is a strong signal a table is about to be used, so warm
      // its contextual icons then instead of waiting for the Table tab to be drawn.
      if (cmd.name === 'table' && AuroraDocs.hasTables) {
        var warmTable = function () { self._ensureTableIcons(); };
        btn.addEventListener('pointerenter', warmTable, { once: true });
        btn.addEventListener('focus', warmTable, { once: true });
      }
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep the selection
      btn.addEventListener('click', function (e) {
        var modalsBefore = self._modals ? self._modals.length : 0;
        var popBefore = self._openPopover;
        self._runCommand(cmd, btn);
        // A keyboard click returns focus to the text only when the command left no dialog or
        // popover open. Checking after the timeout let a quickly closed dialog lose focus later.
        var openedModal = (self._modals ? self._modals.length : 0) !== modalsBefore;
        var openedPopover = self._openPopover !== popBefore;
        if (e.detail === 0 && !openedModal && !openedPopover) self._returnToolbarFocus();
      });
      return btn;
    }

    // popover-backed controls: font, size, block, colours, and plugin menus. In the ribbon the
    // document-level controls are large fields too: their icon sits above the current value, as on
    // the other ribbon buttons, instead of shrinking into a compact row.
    var ribbonField = ribbon && (cmd.type === 'block' || cmd.type === 'font' || cmd.type === 'color' || cmd.name === 'justify');
    if (ribbonField && !cmd.text) content.push(make('span', { class: 'aurora-btn-text', text: label }));
    var pop = make('button', {
      type: 'button', class: 'aurora-btn aurora-btn-pop' + (cmd.type === 'color' ? ' aurora-btn-color' : '') +
        (cmd.type === 'block' || cmd.type === 'font' ? ' aurora-btn-field' : '') +
        (ribbon ? (ribbonField ? ' aurora-ribbon-field' : ' aurora-ribbon-compact') : ''), 'data-cmd': cmd.name,
      'data-tooltip': tip, 'aria-expanded': 'false', 'aria-disabled': 'false'
    }, content.concat(cmd.type === 'color' ? [make('span', { class: 'aurora-swatch-bar', style: { background: cmd.swatch || 'currentColor' } })] : []));
    if (!icon) pop.setAttribute('data-icon-name', iconKeyName);
    pop.setAttribute('aria-label', label);
    var popupRole = cmd.panelRole || 'menu';
    if (popupRole === 'menu' || popupRole === 'dialog') pop.setAttribute('aria-haspopup', popupRole);
    if (sc) pop.setAttribute('aria-keyshortcuts', this._ariaKeys(sc));
    if (cmd.type === 'font') {
      pop.classList.add('aurora-btn-wide');
      // The font-name and font-size controls each follow the caret. Track both.
      if (cmd.name === 'font') this._fontBtn = pop;
      if (cmd.name === 'fontSize') this._fontSizeBtn = pop;
    }
    if (cmd.name === 'blockType') this._blockBtn = pop;
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pop.addEventListener('click', function (e) { e.stopPropagation(); self._togglePopover(cmd, pop); });
    return pop;
  };

  /** The icon keys the current bar layout can draw, without building any controls. */
  P._toolbarIconNames = function () {
    var self = this;
    var names = [];
    var add = function (cmd) {
      if (!cmd) return;
      var key = iconKey(cmd.icon || cmd.name);
      if (names.indexOf(key) < 0) names.push(key);
    };
    if (this._ribbonOn()) {
      this._ribbonTabs().forEach(function (tab) { tab.commands.forEach(add); });
      var cfg = this._ribbonConfig();
      var qat = this._ribbonCustom && this._ribbonCustom.quickAccess;
      var qatNames = Array.isArray(qat) ? qat : (cfg.quickAccess === false ? [] : (cfg.quickAccess || ['commandPalette', 'save', 'undo', 'redo']));
      qatNames.forEach(function (name) { add(self.commands.get(name)); });
    } else if (this._toolbarGroups()) {
      this._toolbarGroups().forEach(function (group) {
        group.forEach(function (name) { add(self.commands.get(name)); });
      });
    } else {
      this._flatLayout().forEach(function (entry) {
        entry.names.forEach(function (name) { add(self.commands.get(name)); });
      });
    }
    return names;
  };

  /** The icon names still marked on controls under `roots`, in document order. */
  P._markedIconNames = function (roots) {
    var names = [];
    var add = function (node) {
      var name = node.getAttribute && node.getAttribute('data-icon-name');
      if (name && names.indexOf(name) < 0) names.push(name);
    };
    (roots || []).forEach(function (root) {
      if (!root) return;
      add(root);
      if (root.querySelectorAll) Array.prototype.slice.call(root.querySelectorAll('[data-icon-name]')).forEach(add);
    });
    return names;
  };

  /**
   * A set that failed is reported once per attempt and switches the bar back to its text labels, so
   * a control is never left as an empty box. A later success clears that state.
   */
  P._announceIconFailure = function (names) {
    if (!names || !names.length) return;
    if (this.toolbar) this.toolbar.classList.add('aurora-icons-failed');
    this.emit('iconsfailed', { names: names.slice(), editor: this });
  };

  /** Fills the marked controls under `roots` in place; true when anything was patched. */
  P._fillIcons = function (roots) {
    var patched = this._patchIconNodes(roots);
    if (patched) this._afterIconPatch();
    return patched;
  };

  /** Loads the icons marked on controls in `roots`, then fills them in. Never rebuilds the bar. */
  P._hydrateIcons = function (roots, force) {
    var self = this;
    var names = this._markedIconNames(roots);
    if (!names.length) {
      if (this.toolbar) this.toolbar.classList.remove('aurora-icons-failed');
      return Promise.resolve(false);
    }
    // A name another control already loaded is filled in now; only what is still missing costs a
    // request. "Nothing to fetch" is not a failure, which is why the fetch result is not the test.
    var missing = names.filter(function (name) { return !self._icons[name]; });
    if (!missing.length) return Promise.resolve(this._fillIcons(roots));
    return this._ensureIcons(missing, force).then(function () {
      if (self._destroyed) return false;
      var patched = self._fillIcons(roots);
      var left = self._markedIconNames(roots);
      if (left.length) self._announceIconFailure(left);
      else if (self.toolbar) self.toolbar.classList.remove('aurora-icons-failed');
      return patched;
    });
  };

  /**
   * Retries the icons that failed, and picks up icons the host changed in options.icons after init.
   * This is the public path to the same fill-in-place machinery the loader uses.
   */
  P.refreshIcons = function () {
    if (this._destroyed) return Promise.resolve(false);
    return this._hydrateIcons([this.toolbar, this._contextBar, this._selectionBar], true);
  };

  /**
   * Replaces only the controls whose icon arrived. Rebuilding one control reattaches its handlers
   * and gives it the right ribbon label; doing that per control leaves the rest of the bar, its
   * scroll position and any open popover alone.
   */
  P._patchIconNodes = function (roots) {
    var self = this;
    var patched = false;
    var fill = function (node) {
      var name = node.getAttribute('data-icon-name');
      if (!name || !self._icons[name]) return false;
      var cmdName = node.getAttribute('data-cmd');
      var cmd = cmdName ? self.commands.get(cmdName) : null;
      // A normal toolbar control is safest rebuilt: _buildControl knows its text, ribbon label
      // and popover wiring. Menus and Quick Access buttons keep their own markup.
      if (cmd && node.classList.contains('aurora-btn') && !node.classList.contains('aurora-qat-btn')
        && !node.classList.contains('aurora-menubtn')) {
        var fresh = self._buildControl(cmd);
        if (fresh && !fresh.getAttribute('data-icon-name')) {
          // The bar's fold list holds node references. Swap in the fresh control and keep its
          // folded state, or later resizes read detached nodes and lose the command.
          fresh.hidden = node.hidden;
          if (self._flatGroups) {
            self._flatGroups.forEach(function (g) {
              var at = g.nodes.indexOf(node);
              if (at >= 0) g.nodes[at] = fresh;
            });
          }
          node.parentNode.replaceChild(fresh, node);
          return true;
        }
      }
      var icon = self._iconNode(name);
      if (!icon) return false;
      // Swap the reserved box rather than inserting beside it, so the control keeps its width.
      var placeholder = node.querySelector('.aurora-icon-pending');
      if (placeholder && placeholder.parentNode) placeholder.parentNode.replaceChild(icon, placeholder);
      else node.insertBefore(icon, node.firstChild);
      node.classList.add('has-icon');
      node.removeAttribute('data-icon-name');
      // The text was this control's fallback (a rebuilt button already carries the right label).
      var pendingText = node.querySelector('.aurora-pending-text');
      if (pendingText && pendingText.parentNode) pendingText.parentNode.removeChild(pendingText);
      if (node.classList.contains('aurora-qat-btn')) {
        var text = node.querySelector('.aurora-qat-text');
        if (text) text.parentNode.removeChild(text);
      }
      return true;
    };
    (roots || []).forEach(function (root) {
      if (!root) return;
      if (root.getAttribute && root.getAttribute('data-icon-name') && fill(root)) { patched = true; return; }
      if (!root.querySelectorAll) return;
      Array.prototype.slice.call(root.querySelectorAll('[data-icon-name]')).forEach(function (node) {
        if (fill(node)) patched = true;
      });
    });
    return patched;
  };

  /** Keeps the bar's derived state in step after control nodes were replaced. */
  P._afterIconPatch = function () {
    this._updateButtonStates();
    this._updateFontIndicator();
    this._syncSaveButton();
    this._markTooltipEdges();
    this._initRoving();
    if (this._ribbonOn()) this._layoutRibbonPanels(true);
    if (this._contextBar && this._refreshContextBar) this._refreshContextBar();
  };

  /** A regained network or a returning tab retries what failed; nothing else would. */
  P._setupIconRecovery = function () {
    if (this._iconRecovery) return;
    var self = this;
    var retry = function () {
      if (self._destroyed || !self.toolbar) return;
      if (self.toolbar.querySelector('[data-icon-name]')) self.refreshIcons();
    };
    var onVisible = function () { if (document.visibilityState === 'visible') retry(); };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);
    this._iconRecovery = function () {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  };

  /**
   * Warms the icons of commands the current bar does not draw, once the user has clicked or typed
   * into this editor and the page is idle. That first contact is the signal that its hidden
   * commands may be wanted: an idle callback fires almost immediately after `ready`, so prefetching
   * before it spent requests on artwork nobody had asked for, and every editor on a page did it at
   * once. A `focusin` is deliberately not a trigger: an `autofocus` field or a scripted focus fires
   * it with nobody reaching for a command. Skipped on a metered or slow connection for the same
   * reason.
   */
  P._prefetchIconsIdle = function () {
    var self = this;
    if (this.options.iconPrefetch === false) return;
    if (typeof this._ensureIcons !== 'function') return;
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && (conn.saveData || /(^|-)(slow-)?2g$/.test(conn.effectiveType || ''))) return;
    var limit = typeof this.options.iconPrefetchMax === 'number' ? this.options.iconPrefetchMax : 24;
    var names = [];
    this.commands.forEach(function (cmd) {
      if (names.length >= limit || !cmd) return;
      if (self.features[cmd.name] === false) return;
      var key = iconKey(cmd.icon || cmd.name);
      if (!self._icons[key] && names.indexOf(key) < 0) names.push(key);
    });
    if (!names.length) return;
    var scheduled = false;
    var warm = function () {
      if (scheduled || self._destroyed) return;
      scheduled = true;
      var run = function () { if (!self._destroyed) self._ensureIcons(names); };
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 2000 });
      else setTimeout(run, 600);
    };
    var root = this.root;
    if (!root || !root.addEventListener) return;
    // `destroy()` calls this, so an editor replaced before its first contact keeps no listener on a
    // root that outlives it.
    var release = function () {
      root.removeEventListener('pointerdown', asked, true);
      root.removeEventListener('keydown', asked, true);
      if (self._prefetchCleanup === release) self._prefetchCleanup = null;
    };
    var asked = function () {
      release();
      warm();
    };
    self._prefetchCleanup = release;
    root.addEventListener('pointerdown', asked, true);
    root.addEventListener('keydown', asked, true);
  };

  /** The theme class for a panel on <body>, outside the editor root, which no longer inherits it. */
  P._panelTheme = function () {
    if (this.themeName) return 'aurora-theme-' + this.themeName();
    return this.root && this.root.classList.contains('aurora-theme-dark') ? 'aurora-theme-dark' : 'aurora-theme-light';
  };

  /** Opens a control's popover, or closes it when that same control already has it open. */
  P._togglePopover = function (cmd, btn) {
    this._saveSelectionForUI();
    if (this._openPopover && this._openPopover.owner === btn) { this._closePopover(); return; }
    this._closePopover();
    var content = cmd.popover ? cmd.popover.call(cmd, this, btn) : null;
    if (content) this._openPopover_(btn, content, cmd);
  };

  /** A menu shown as text across the toolbar: its icon, the label, and the access key underlined. */
  P._buildTextMenu = function (cmd, label) {
    var self = this;
    var key = String(cmd.accessKey).toLowerCase();
    var idx = label.toLowerCase().indexOf(key);
    var text = idx >= 0
      ? [document.createTextNode(label.slice(0, idx)), make('u', { class: 'aurora-mnemonic', text: label.charAt(idx) }), document.createTextNode(label.slice(idx + 1))]
      : [document.createTextNode(label)];
    var content = [];
    var icon = this._iconNode(cmd.icon || cmd.name);
    if (icon) content.push(icon);
    content.push(make('span', { class: 'aurora-menu-label' }, text));
    var btn = make('button', {
      type: 'button', class: 'aurora-menubtn', 'data-cmd': cmd.name, 'data-access-key': key,
      // The menu opens with its underlined letter while the bar has focus (see _onMenuBarKey).
      'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-keyshortcuts': key.toUpperCase(),
      'aria-label': label, title: label + ' (' + key.toUpperCase() + ')'
    }, content);
    if (!icon) btn.setAttribute('data-icon-name', iconKey(cmd.icon || cmd.name));
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function (e) { e.stopPropagation(); self._togglePopover(cmd, btn); });
    // With a text menu open, moving the pointer onto another menu opens that menu and closes the
    // previous one, like a menu bar. Keyboard movement is handled separately (_onMenuBarKey).
    btn.addEventListener('mouseenter', function () {
      if (!self._openPopover || self._openPopover.owner === btn) return;
      if (!btn.closest('.aurora-toolbar') || self._openPopover.owner.closest('.aurora-toolbar') !== btn.closest('.aurora-toolbar')) return;
      btn.focus({ preventScroll: true });
      self._togglePopover(cmd, btn);
    });
    return btn;
  };

  /**
   * Keys for the text menu bar. They work only while a menu button has keyboard focus, so they
   * never run while the user is typing in the document, and they add no global shortcut that
   * could clash with editor or browser shortcuts. Left/Right move to the next or previous menu;
   * while a menu is open they also open the neighbouring menu and close the current one.
   * A menu's underlined letter moves focus to that menu and opens it.
   */
  P._onMenuBarKey = function (e) {
    if (this.options.toolbarStyle !== 'text' || this._locked) return false;
    var btn = e.target && e.target.closest ? e.target.closest('.aurora-menubtn') : null;
    if (!btn || !this.toolbar || !this.toolbar.contains(btn)) return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    var self = this;
    var menus = Array.prototype.slice.call(this.toolbar.querySelectorAll('.aurora-menubtn'));
    var idx = menus.indexOf(btn);
    var openHere = !!(this._openPopover && this._openPopover.owner === btn);
    var go = function (target) {
      target.focus();
      self._closePopover();
      self._saveSelectionForUI();
      var cmd = self.commands.get ? self.commands.get(target.getAttribute('data-cmd')) : null;
      var content = cmd && cmd.popover ? cmd.popover.call(cmd, self, target) : null;
      if (content) self._openPopover_(target, content, cmd);
    };
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      var step = e.key === 'ArrowRight' ? 1 : -1;
      var next = menus[(idx + step + menus.length) % menus.length];
      e.preventDefault();
      if (this._openPopover || openHere) go(next); else next.focus();
      return true;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      if (openHere) return false;   // already open: let the click or key handling of the menu proceed
      e.preventDefault();
      btn.click();
      return true;
    }
    if (/^[a-z]$/i.test(e.key || '') && !openHere) {
      var letter = e.key.toLowerCase();
      var match = menus.filter(function (m) { return m.getAttribute('data-access-key') === letter; })[0];
      if (match) { e.preventDefault(); match.focus(); match.click(); return true; }
    }
    return false;
  };

  // Auto-hide the toolbar: it stays out of the way until the editor is focused or hovered.
  // A pin button keeps it open. The pin state is kept on the editor, not in the saved content.
  P._setupAutoHide = function () {
    if (this._autoHideHandlers) return;   // one set of listeners, however often the mode is asked for
    var self = this, tb = this.toolbar;
    tb.classList.add('aurora-tb-autohide');
    this._tbPinned = false;   // pin state lives on the editor, so it survives toolbar rebuilds
    // The fullscreen fold keeps the bar down until a pointer or the grip opens it; a focus that a
    // command returns to the text must not open it again (see _setFullscreenToolbar).
    var show = function () {
      if (self._locked) return;
      if (self._fsToolbarFolded && !tb.classList.contains('aurora-tb-show')) return;
      tb.classList.add('aurora-tb-show');
    };
    var hide = function () { if (!self._tbPinned) tb.classList.remove('aurora-tb-show'); };
    var focusout = function () { setTimeout(function () {
      if (!self.main.contains(document.activeElement)) hide();
    }, 0); };
    this.main.addEventListener('mouseenter', show);
    this.main.addEventListener('mouseleave', hide);
    this.main.addEventListener('focusin', show);
    this.main.addEventListener('focusout', focusout);
    this._autoHideHandlers = { show: show, hide: hide, focusout: focusout };
  };

  /**
   * Takes the auto-hide behaviour off again. Fullscreen on a phone folds the toolbar itself, and that
   * fold must not survive the mode, so it is removed here rather than left on the page.
   */
  P._teardownAutoHide = function () {
    var h = this._autoHideHandlers;
    if (!h) return;
    this.main.removeEventListener('mouseenter', h.show);
    this.main.removeEventListener('mouseleave', h.hide);
    this.main.removeEventListener('focusin', h.show);
    this.main.removeEventListener('focusout', h.focusout);
    this._autoHideHandlers = null;
    if (this.toolbar) this.toolbar.classList.remove('aurora-tb-autohide', 'aurora-tb-show');
  };

  // Builds the pin button for the toolbar. It is called on every render, because rendering clears the bar.
  P._appendAutoHidePin = function () {
    var self = this, tb = this.toolbar;
    var pinned = !!this._tbPinned;
    var pin = make('button', {
      type: 'button', class: 'aurora-btn aurora-tb-pin', 'aria-pressed': String(pinned),
      'aria-label': this.t('pinToolbar'), 'data-tooltip': this.t('pinToolbar')
    }, [make('span', { text: '📌' })]);
    pin.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pin.addEventListener('click', function () {
      if (self._locked) return;   // a locked editor has no toolbar to pin
      self._tbPinned = !self._tbPinned;
      tb.classList.toggle('aurora-tb-pinned', self._tbPinned);
      tb.classList.toggle('aurora-tb-show', self._tbPinned);
      pin.setAttribute('aria-pressed', String(self._tbPinned));
    });
    tb.classList.toggle('aurora-tb-pinned', pinned);
    // In ribbon mode the pin belongs in the tab strip, not under the panels.
    (tb.querySelector('.aurora-ribbon-tabs') || tb).appendChild(pin);
  };

  // Collapsed side toolbar: the editor keeps only a narrow rail with a Tools button. The full toolbar opens from
  // it as a panel on <body>, beside the rail, so the text does not move. Escape, a click outside the panel, or
  // choosing a command closes it, and focus returns to the rail button.
  P._setupCollapsedSide = function () {
    var self = this;
    this.railButton = make('button', {
      type: 'button', class: 'aurora-btn aurora-side-rail', 'aria-expanded': 'false',
      'aria-label': this.t('tools') || 'Tools', 'data-tooltip': this.t('tools') || 'Tools'
    }, [make('span', { class: 'aurora-btn-text', text: this.t('tools') || 'Tools' })]);
    this.railButton.addEventListener('mousedown', function (e) { e.preventDefault(); });
    this.railButton.addEventListener('click', function () { self._toggleSidePanel(); });
    this.toolbar.classList.add('aurora-tb-collapsed');
    this._sidePanelOpen = false;
  };

  /** Opens the collapsed side toolbar's panel (sideToolbar: 'collapsed'). Does nothing for other toolbars or when locked. */
  P.openToolbar = function () { if (this._sideCollapsed) this._openSidePanel(); };
  /** Closes the collapsed side toolbar's panel. Focus returns to its Tools button. */
  P.closeToolbar = function () { if (this._sideCollapsed) this._closeSidePanel(true); };

  P._toggleSidePanel = function () {
    if (this._sidePanelOpen) this._closeSidePanel(true);
    else this._openSidePanel();
  };

  P._openSidePanel = function () {
    if (this._sidePanelOpen || this._locked) return;
    var self = this, tb = this.toolbar;
    this._sidePanelOpen = true;
    this.railButton.setAttribute('aria-expanded', 'true');
    // Panel: the toolbar itself, moved to <body> with fixed positioning beside the rail, so the editor's
    // overflow:clip cannot cut it off. Its theme class is copied from the editor.
    this._sidePanelHome = { parent: tb.parentNode, next: tb.nextSibling };
    // The side-toolbar rules are scoped to .aurora.aurora-tb-left (or -right), and the panel is no longer inside
    // the editor root, so the panel carries those classes and the editor's CSS variables itself.
    var placement = this.options.placement === 'right' ? 'right' : 'left';
    tb.classList.add('aurora', 'aurora-tb-' + placement, 'aurora-side-panel', this._panelTheme(), 'aurora-tb-show');
    if (this._panelDirection) this._panelDirection(tb);
    if (this.root && this.root.style.cssText) tb.setAttribute('style', this.root.style.cssText);
    tb.setAttribute('role', 'toolbar');
    document.body.appendChild(tb);
    // The panel is 46px wide and clips its own overflow, so a host tooltip drawn inside it is cut
    // off. A native title escapes that box; the buttons keep their aria-label and data-tooltip.
    var tips = tb.querySelectorAll('[data-tooltip]:not([title])');
    for (var i = 0; i < tips.length; i++) tips[i].setAttribute('title', tips[i].getAttribute('data-tooltip'));
    this._placeSidePanel();
    this._sidePanelOutside = function (e) {
      if (tb.contains(e.target) || self.railButton.contains(e.target)) return;
      self._closeSidePanel(false);
    };
    this._sidePanelKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); self._closeSidePanel(true); }
    };
    // A command chosen from the panel closes it; the command then runs as usual.
    this._sidePanelPick = function (e) {
      if (e.target.closest && e.target.closest('.aurora-btn, .aurora-popover-item') && !e.target.closest('.aurora-tb-pin')) {
        if (!e.target.closest('[aria-haspopup], [aria-expanded]')) self._closeSidePanel(false);
      }
    };
    setTimeout(function () {
      document.addEventListener('mousedown', self._sidePanelOutside, true);
      document.addEventListener('keydown', self._sidePanelKey, true);
      tb.addEventListener('click', self._sidePanelPick);
    }, 0);
    var first = tb.querySelector('button');
    if (first) first.focus();
  };

  // Places the panel right of the rail (left toolbar) or left of it (right toolbar), kept inside the viewport.
  P._placeSidePanel = function () {
    var tb = this.toolbar, r = this.railButton.getBoundingClientRect();
    var MARGIN = 8, vw = window.innerWidth, vh = window.innerHeight;
    var w = tb.offsetWidth || 46, h = Math.min(tb.scrollHeight, vh - 2 * MARGIN);
    var onLeft = this.options.placement === 'left';
    var left = onLeft ? r.right + 4 : r.left - w - 4;
    left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
    var top = Math.max(MARGIN, Math.min(r.top, vh - h - MARGIN));
    tb.style.position = 'fixed';
    tb.style.left = left + 'px';
    tb.style.top = top + 'px';
    tb.style.maxHeight = (vh - top - MARGIN) + 'px';
  };

  P._closeSidePanel = function (returnFocus) {
    if (!this._sidePanelOpen) return;
    var tb = this.toolbar, home = this._sidePanelHome;
    this._sidePanelOpen = false;
    document.removeEventListener('mousedown', this._sidePanelOutside, true);
    document.removeEventListener('keydown', this._sidePanelKey, true);
    tb.removeEventListener('click', this._sidePanelPick);
    tb.classList.remove('aurora', 'aurora-tb-left', 'aurora-tb-right', 'aurora-side-panel', 'aurora-theme-light', 'aurora-theme-dark', 'aurora-theme-hc', 'aurora-tb-show');
    tb.removeAttribute('style');
    if (home && home.parent) home.parent.insertBefore(tb, home.next && home.next.parentNode === home.parent ? home.next : null);
    this.railButton.setAttribute('aria-expanded', 'false');
    if (returnFocus && this.railButton.focus) this.railButton.focus();
  };

  P._saveSelectionForUI = function () {
    var r = this._currentRange();
    if (r) this._savedRange = r;
  };

  // While locked, only print and fullscreen may run. Every other command, from the toolbar, a menu
  // or a shortcut, is refused here, so no path can change the content.
  var LOCK_ALLOWED = { print: true, fullscreen: true };
  P._lockBlocks = function (cmd) { return !!this._locked && !LOCK_ALLOWED[cmd.name]; };

  P._runCommand = function (cmd, btn) {
    if (this._destroyed) return;
    if (this._lockBlocks(cmd)) return;
    if (this.mode === 'code' && cmd.codeView !== true && !cmd.handlesCode) {
      if (cmd.codeFallback) { cmd.codeFallback.call(cmd, this, btn); return; }
      this.notify(this.t('notInCodeView'), 'error');
      return;
    }
    // Remember the control before restoring the caret: _restoreRange focuses the editable, and
    // a dialog opened by this command should return focus to the control that started it.
    var prevTrigger = this._commandTrigger;
    if (btn && btn.nodeType === 1 && btn !== this.editable) this._commandTrigger = btn;
    this._restoreRange();
    // A command that only has a popover (such as Emoji) opens it, anchored to the button that
    // triggered it. Without this, choosing it from a menu did nothing.
    if (typeof cmd.run !== 'function' && typeof cmd.popover === 'function') {
      var anchor = btn || this.toolbar.querySelector('[data-cmd="' + cmd.name + '"]') || this.toolbar.querySelector('[data-cmd="insertMenu"]') || this.toolbar;
      var content = cmd.popover.call(cmd, this, anchor);
      if (content) this._openPopover_(anchor, content, cmd);
      this._updateButtonStates();
      this._commandTrigger = prevTrigger;
      return;
    }
    try {
      if (typeof cmd.run === 'function') cmd.run.call(cmd, this, btn);
    } catch (err) {
      console.error('AuroraDocs command "' + cmd.name + '" failed:', err);
      this._flashCommandError(btn);
      this.notify(String(err && err.message || err), 'error');
    } finally {
      this._commandTrigger = prevTrigger;
    }
    this._updateButtonStates();
    // A phone folds its fullscreen toolbar again once the command has run.
    if (this._fsAfterCommand) this._fsAfterCommand(cmd);
  };

  P._updateButtonStates = function () {
    if (!this.toolbar) return;
    var self = this;
    this._updateColourBars();
    this.toolbar.querySelectorAll('[data-cmd]').forEach(function (btn) {
      var cmd = self.commands.get(btn.getAttribute('data-cmd'));
      if (!cmd) return;
      if (cmd.active) {
        var on = false;
        try { on = !!cmd.active.call(cmd, self); } catch (e) { on = false; }
        if (btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        else btn.classList.toggle('aurora-on', on);
      }
      var blocked = self.mode === 'code' && !cmd.handlesCode && !cmd.codeFallback;
      // A command that can move a locked page out of its state, such as the workflow panel in
      // review, opts in; every other command is off while read-only.
      var keep = cmd.name === 'readOnly' || cmd.name === 'print' || cmd.name === 'fullscreen'
        || cmd.name === 'save' || cmd.keepWhenReadOnly === true;
      if (blocked || (self._readOnly && !keep)) btn.disabled = true;
      else if (cmd.enabled) {
        var ok = true;
        try { ok = !!cmd.enabled.call(cmd, self); } catch (e) { ok = true; }
        btn.disabled = !ok;
      } else btn.disabled = false;
      // Every button reports its disabled state to assistive technology, including the ones no
      // command gates: a disabled native button cannot be focused, so aria-disabled is the only
      // state a screen reader can announce from outside it.
      btn.setAttribute('aria-disabled', btn.disabled ? 'true' : 'false');
      if (btn.disabled && (blocked || self._readOnly)) { btn.title = self.t(blocked ? 'notInCodeView' : 'readOnly'); btn._auroraReasonTitle = true; }
      else if (btn.disabled && cmd.enabled) { btn.title = self.t('unavailable') || ''; btn._auroraReasonTitle = true; }
      else if (btn._auroraReasonTitle) { btn.removeAttribute('title'); btn._auroraReasonTitle = false; }
    });
  };

  P._updateFontIndicator = function () {
    if (!this._fontBtn) return;
    var info = this.getFontAtCaret();
    var name = this._fontNameFor(info.family);
    var label = this._fontBtn.querySelector('.aurora-btn-text');
    if (label) label.textContent = name;
    this._fontBtn.setAttribute('title', this.t('font'));
    // The accessible name must contain the visible text, so it is the command label plus the current value.
    this._fontBtn.setAttribute('aria-label', this.t('font') + ': ' + name);
    if (this._fontSizeBtn) {
      var size = info.size || '';
      var sizeText = this._fontSizeBtn.querySelector('.aurora-btn-text');
      if (sizeText && size) sizeText.textContent = size;
      this._fontSizeBtn.setAttribute('aria-label', this.t('fontSize') + ': ' + (size || ''));
    }
    if (this._blockBtn) {
      var block = this.getBlockType();
      var blockNames = { p: 'paragraph', h1: 'heading1', h2: 'heading2', h3: 'heading3', blockquote: 'quote', pre: 'preformatted' };
      var blockLabel = this.t(blockNames[block] || 'paragraph');
      var blockText = this._blockBtn.querySelector('.aurora-btn-text');
      if (blockText) blockText.textContent = blockLabel;
      this._blockBtn.setAttribute('aria-label', this.t('blockType') + ': ' + blockLabel);
    }
  };

  P._fontNameFor = function (family) {
    var list = this.options.fonts || [];
    var norm = function (s) { return String(s || '').replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase(); };
    for (var i = 0; i < list.length; i++) {
      var first = norm(list[i].family.split(',')[0]);
      if (norm(family).indexOf(first) === 0) return list[i].name;
    }
    return family ? family.split(',')[0].replace(/["']/g, '').trim() : this.t('noFont');
  };

  /* ---------- popovers ---------- */

  P._openPopover_ = function (anchor, content, cmd) {
    this._closePopover();
    // Menus hold menu items. A command whose panel holds free-form content (a list of notes,
    // a form) sets panelRole: 'group' so it isn't announced as a menu.
    var role = cmd && cmd.panelRole ? cmd.panelRole : 'menu';
    var pop = make('div', { class: 'aurora-popover', role: role, 'aria-label': this.t(cmd && cmd.label || 'more') });
    pop.appendChild(content);
    // The panel itself carries the menu role. A menu container inside it would nest menus and for
    // example make Orca announce "menu" twice, so the inner container stays plain structure.
    if (role === 'menu' && content && content.getAttribute && content.getAttribute('role') === 'menu') {
      content.removeAttribute('role');
    }
    // Like the context menu, the panel sits on <body> with fixed positioning, so the editor's
    // overflow:clip can't cut it off. It carries the editor's theme class to get the same colours.
    pop.classList.add(this._panelTheme());
    if (this._panelDirection) this._panelDirection(pop);
    pop.style.position = 'fixed';
    document.body.appendChild(pop);
    // A panel can measure its own sticky header once it is in the page.
    if (content && typeof content._auroraOpened === 'function') content._auroraOpened(pop);
    this._positionPopover(pop, anchor);
    anchor.setAttribute('aria-expanded', 'true');
    var self = this;
    this._openPopover = { el: pop, owner: anchor, cmd: cmd, onClose: cmd && cmd.onClose };
    var out = function (e) {
      if (pop.contains(e.target) || anchor.contains(e.target)) return;
      self._closePopover();
      document.removeEventListener('mousedown', out, true);
    };
    this._popoverOutside = out;
    // The panel is outside the editor, so the editor's Escape handler does not see keys pressed in it.
    this._popoverKey = function (e) {
      if (e.key === 'Escape') {
        // Escape in a search field with text clears the query first; the picker handles that.
        if (e.target && e.target.matches && e.target.matches('.aurora-chars-search') && e.target.value) return;
        self._closePopover(); anchor.focus && anchor.focus(); return;
      }
      // The character picker has its own arrow-key grid navigation. Tab moves through its
      // controls (search, tones, clear, grid) and closes it at the last one, so it never
      // leaves the panel open while focus moves elsewhere on the page.
      if (e.target && e.target.closest && e.target.closest('.aurora-chars')) {
        if (e.key === 'Tab') {
          var panel = e.target.closest('.aurora-popover');
          var stops = panel ? Array.prototype.filter.call(panel.querySelectorAll('button,input,[tabindex]'), function (el) {
            if (el.disabled || el.hidden || el.tabIndex < 0) return false;
            if (el.closest('[hidden]')) return false;
            var rect = el.getBoundingClientRect();
            return rect.width > 0 || rect.height > 0;
          }) : [];
          var atEdge = stops.length && (e.shiftKey ? e.target === stops[0] : e.target === stops[stops.length - 1]);
          if (!atEdge) return;
          e.preventDefault();
          e.stopPropagation();
          self._closePopover();
          anchor.focus && anchor.focus();
        }
        return;
      }
      // Inside an open menu, Arrow keys, Home and End move between its enabled items and wrap at
      // the ends, the same way the context menu does. Other panels keep their own key handling.
      if (!e.altKey && !e.ctrlKey && !e.metaKey && e.target && e.target.closest) {
        var item = e.target.closest('.aurora-popover [role="menuitem"], .aurora-popover [role="menuitemradio"]');
        if (item && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
          var pop = item.closest('.aurora-popover');
          var items = pop ? Array.prototype.filter.call(pop.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'), function (el) {
            if (el.disabled || el.hidden || el.tabIndex < 0) return false;
            if (el.closest('[hidden]')) return false;
            var rect = el.getBoundingClientRect();
            return rect.width > 0 || rect.height > 0;
          }) : [];
          if (items.length) {
            e.preventDefault();
            e.stopPropagation();
            var at = items.indexOf(item);
            var next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
              : e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
            items[next].focus();
          }
          return;
        }
      }
      // In a text menu bar, Left and Right move to the neighbouring menu from inside an open menu too.
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && anchor.classList.contains('aurora-menubtn') && self.options.toolbarStyle === 'text') {
        var menus = Array.prototype.slice.call(self.toolbar.querySelectorAll('.aurora-menubtn'));
        var step = e.key === 'ArrowRight' ? 1 : -1;
        var next = menus[(menus.indexOf(anchor) + step + menus.length) % menus.length];
        e.preventDefault();
        e.stopPropagation();
        self._closePopover();
        next.focus();
        var cmd = self.commands.get(next.getAttribute('data-cmd'));
        var content = cmd && cmd.popover ? cmd.popover.call(cmd, self, next) : null;
        if (content) self._openPopover_(next, content, cmd);
      }
    };
    // Keep the panel with its button while the page or a container scrolls, and close it
    // when the button leaves the viewport.
    var raf = 0;
    this._popoverScrollRaf = 0;
    this._popoverScroll = function (e) {
      if (raf || (e.target && pop.contains(e.target))) return;
      raf = requestAnimationFrame(function () {
        raf = 0; self._popoverScrollRaf = 0;
        if (!self._openPopover || self._openPopover.el !== pop) return;
        var ar = anchor.getBoundingClientRect();
        if (ar.bottom < 0 || ar.top > window.innerHeight) { self._closePopover(); return; }
        self._positionPopover(pop, anchor);
      });
      self._popoverScrollRaf = raf;
    };
    window.addEventListener('scroll', this._popoverScroll, true);
    setTimeout(function () {
      if (!self._openPopover || self._openPopover.el !== pop) return;
      document.addEventListener('mousedown', out, true);
      document.addEventListener('keydown', self._popoverKey, true);
    }, 0);
    // Menu and list items can name icons the bar does not draw, so fill those in too.
    this._hydrateIcons([pop]);
    // A single-choice list opens on its current value, so the highlight marks the active choice.
    // Command menus opt out and keep the first item, because their checked items are active commands.
    var first = pop.querySelector('.aurora-popover-list:not([data-open-first]) [role="menuitemradio"][aria-checked="true"]')
      || pop.querySelector('button,input,select');
    if (first) first.focus();
    return pop;
  };

  /**
   * Places a toolbar panel directly under its button (or above it on a bottom toolbar), aligned
   * to the button's left edge. If the panel doesn't fit on the chosen side it flips to the other
   * side; it is then clamped to the viewport, and capped in height so a long list scrolls.
   */
  P._positionPopover = function (pop, anchor) {
    var GAP = 4, MARGIN = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    // A new position recomputes the cap: the room on the chosen side may have changed.
    pop.style.maxHeight = '';
    // Every toolbar dropdown opens from its own button: directly below it, or above it on a bottom
    // toolbar. Measuring the whole bar instead put panels far from their buttons (see the placement check).
    var ar = anchor.getBoundingClientRect();
    var wantAbove = this.options.placement === 'bottom';
    // On a bottom toolbar the button sits inside the bar padding. Keep the panel close to its
    // button but above the bar edge too, so it does not cover the toolbar border.
    var anchorGap = GAP;
    if (wantAbove && this.toolbar) {
      var barRect = this.toolbar.getBoundingClientRect();
      anchorGap = Math.max(GAP, Math.min(8, ar.top - barRect.top - 1));
    }
    // Cap height to the space on the preferred side first, so a long list still fits there.
    var roomBelow = vh - ar.bottom - GAP - MARGIN;
    var roomAbove = ar.top - anchorGap - MARGIN;
    var roomSide = wantAbove ? roomAbove : roomBelow;
    if (roomSide > 0 && pop.offsetHeight > roomSide) pop.style.maxHeight = Math.max(120, roomSide) + 'px';
    var h = pop.offsetHeight;
    var below = ar.bottom + GAP;
    var above = ar.top - anchorGap - h;
    var top = wantAbove ? ((above >= MARGIN || roomBelow < h) ? above : below)
      : ((below + h <= vh - MARGIN || roomAbove < h) ? below : above);
    pop.style.top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN)) + 'px';
    pop.style.left = Math.max(MARGIN, Math.min(ar.left, vw - pop.offsetWidth - MARGIN)) + 'px';
  };

  /**
   * Attaches an inline popup (slash or mention list) to the page body, fixed, so the editor's
   * overflow:clip cannot cut it off, and copies the editor's theme class. Call placeAtCaret()
   * with the caret rectangle each time the popup is redrawn.
   */
  P._attachInlinePopup = function (popup) {
    popup.classList.add(this._panelTheme());
    if (this._panelDirection) this._panelDirection(popup);
    popup.style.position = 'fixed';
    if (popup.parentNode !== document.body) document.body.appendChild(popup);
    return popup;
  };

  /** Places an inline popup just under the caret rectangle, flipping above it when there is no room below. */
  P._placeAtCaret = function (popup, caret) {
    if (!caret) return;
    var GAP = 4, MARGIN = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    var h = popup.offsetHeight, w = popup.offsetWidth;
    var below = caret.bottom + GAP;
    var above = caret.top - GAP - h;
    var top = (below + h <= vh - MARGIN || above < MARGIN) ? below : above;
    top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
    var left = Math.max(MARGIN, Math.min(caret.left, vw - w - MARGIN));
    popup.style.top = top + 'px';
    popup.style.left = left + 'px';
  };

  /** Removes an inline popup from the page body. */
  P._detachInlinePopup = function (popup) {
    if (popup && popup.parentNode) popup.parentNode.removeChild(popup);
  };

  P._closePopover = function () {
    if (!this._openPopover) return;
    var o = this._openPopover;
    this._openPopover = null;
    if (o.owner) o.owner.setAttribute('aria-expanded', 'false');
    if (typeof o.onClose === 'function') o.onClose();
    if (this._popoverOutside) document.removeEventListener('mousedown', this._popoverOutside, true);
    if (this._popoverKey) document.removeEventListener('keydown', this._popoverKey, true);
    if (this._popoverScroll) window.removeEventListener('scroll', this._popoverScroll, true);
    if (this._popoverScrollRaf) cancelAnimationFrame(this._popoverScrollRaf);
    this._popoverKey = null;
    this._popoverScroll = null;
    this._popoverScrollRaf = 0;
    if (o.el.parentNode) o.el.parentNode.removeChild(o.el);
  };

  /** Builds a list popover of items: [{label, value, style, checked, onPick}]. { focusFirst } opens on the first item. */
  P._listPopover = function (items, onPick, opts) {
    var self = this;
    // The items are menu items, so they sit in their own menu. A panel may hold other controls around it.
    var list = make('div', { class: 'aurora-popover-list', role: 'menu' });
    if (opts && opts.focusFirst) list.setAttribute('data-open-first', 'true');
    items.forEach(function (it) {
      var content = [];
      // An optional icon name shows the same icon as the matching toolbar button.
      var hasIcon = false;
      if (it.icon) { var ic = self._iconNode(it.icon); if (ic) { content.push(ic); hasIcon = true; } }
      content.push(make('span', { class: 'aurora-popover-label', text: it.label, style: it.style || null }));
      // A menu item shows its keyboard shortcut on the right, so the key can be learnt from the menu.
      var keys = it.shortcut ? self._shortcutLabel(it.shortcut) : '';
      if (keys) content.push(make('kbd', { class: 'aurora-popover-kbd', text: keys }));
      var btn = make('button', {
        type: 'button', class: 'aurora-popover-item' + (hasIcon ? ' has-icon' : ''), role: 'menuitemradio',
        'aria-checked': it.checked ? 'true' : 'false'
      }, content);
      if (it.icon && !hasIcon) btn.setAttribute('data-icon-name', iconKey(it.icon));
      // aria-keyshortcuts takes the raw combo in ARIA form, e.g. "Control+Shift+8", so screen readers announce it.
      if (it.shortcut) btn.setAttribute('aria-keyshortcuts', self._ariaKeys(it.shortcut));
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        var owner = self._openPopover && self._openPopover.owner;
        self._closePopover();
        // The focused item left with the popover; fall back to the control that opened it so
        // commands that do not open a dialog or move focus keep a keyboard stop.
        if (owner && owner.focus) owner.focus({ preventScroll: true });
        self._restoreRange();
        onPick(it.value, it);
      });
      list.appendChild(btn);
    });
    return list;
  };

  /**
   * A dropdown that groups existing commands. Each item runs its command through the same path
   * as its toolbar button (selection, code view and errors are handled there), shows its icon,
   * and is marked when the command is active. Missing or hidden commands are skipped.
   * Returns a popover command definition; the caller registers it with addCommand().
   */
  P.commandMenu = function (def) {
    var members = def.members || [];
    return {
      name: def.name, group: def.group || 'more', type: 'popover', label: def.label, icon: def.icon || null,
      handlesCode: !!def.handlesCode, accessKey: def.accessKey || null,
      // Kept on the command so the bar can tell a menu with something to open from an empty one.
      members: members.slice(),
      popover: function (ed) {
        var items = [];
        members.forEach(function (memberName) {
          var cmd = ed.commands.get(memberName);
          if (!cmd || ed.features[memberName] === false) return;
          var active = false;
          if (typeof cmd.active === 'function') { try { active = !!cmd.active.call(cmd, ed); } catch (e) { active = false; } }
          items.push({
            label: ed.t(cmd.label || cmd.name), value: memberName, icon: cmd.icon || cmd.name, checked: active,
            cmd: cmd, shortcut: ed._shortcutFor(cmd)
          });
        });
        if (!items.length) return null;
        return ed._listPopover(items, function (value) {
          var target = ed.commands.get(value);
          // Anchor a popover-only item to the menu's own button, so its panel opens where the menu was.
          if (target) ed._runCommand(target, ed.toolbar.querySelector('[data-cmd="' + def.name + '"]'));
        }, { focusFirst: true });
      }
    };
  };

  // Commands that collapse into a menu when toolbarMenus is on, beyond the menu's own member list.
  // They stay in their group on the ribbon, so this only changes the grouped toolbar.
  var EXTRA_MENU_MEMBERS = {
    insertMenu: ['pageBreak', 'dateTime', 'code-lang', 'cell-style'],
    moreMenu: ['save']
  };

  /**
   * Groups related commands under four dropdowns: Insert, Review, View and More. Used when the
   * toolbarMenus option is on, so the bar carries text-level actions plus a few one-click tools
   * (Code view, Fullscreen, Find, Table of contents). Insert, Save and plugin buttons collapse into
   * a menu, so image, link, table-cell and plugin commands never sit on the bar.
   * Each grouped command stays registered, so its shortcut and API keep working.
   */
  P._groupToolbar = function () {
    if (this._ribbonOn()) return;   // the ribbon shows every command in a tab; nothing is hidden in a menu
    var groups = this._menuGroups();
    var self = this;
    var byName = {};
    var listed = {};
    groups.forEach(function (g) {
      byName[g.name] = g;
      g.members.forEach(function (m) { listed[m] = true; });   // never list a command twice
    });
    Object.keys(EXTRA_MENU_MEMBERS).forEach(function (menu) {
      var g = byName[menu];
      if (!g) return;
      EXTRA_MENU_MEMBERS[menu].forEach(function (m) { if (!listed[m]) g.members.push(m); });
    });
    this.commands.forEach(function (cmd) {
      var g = cmd.group === 'plugin' && byName.moreMenu;
      if (!g || listed[cmd.name] || cmd.contextual || cmd.hidden || self.features[cmd.name] === false) return;
      g.members.push(cmd.name);
    });
    var registered = 0;
    groups.forEach(function (g) {
      var present = g.members.filter(function (m) { return self.commands.has(m); });
      if (!present.length) return;
      self.addCommand(self.commandMenu({ name: g.name, label: g.name, icon: g.icon, accessKey: g.accessKey, group: 'menus', handlesCode: !!g.handlesCode, members: present }));
      present.forEach(function (m) { var cmd = self.commands.get(m); if (cmd) cmd.hidden = true; });
      registered++;
    });
    return registered;
  };

  /**
   * True when a menu has at least one member the editor would run now. A grouped menu is built
   * once, so a profile switch afterwards can disable every member of one; the button then leads to
   * an empty panel and is not worth the space.
   */
  P._menuHasItems = function (cmd) {
    var self = this;
    return (cmd.members || []).some(function (name) {
      return self.commands.has(name) && self.features[name] !== false;
    });
  };

  /** A colour palette: presets from options.colors + data-aurora-colors on the container + native picker. */
  P._paletteContent = function (apply, title) {
    var start = null;
    try { var cc = this.getColorAtCaret(); start = title === 'backColor' ? cc.background : cc.text; } catch (e) { start = null; }
    var self = this;
    var wrap = make('div', { class: 'aurora-palette' });
    wrap.appendChild(make('div', { class: 'aurora-palette-title', text: this.t(title || 'foreColor') }));
    this._customColors().forEach(function (c) {
      var sw = make('button', { type: 'button', class: 'aurora-swatch', style: { background: c }, title: c, 'aria-label': c });
      sw.addEventListener('mousedown', function (e) { e.preventDefault(); });
      sw.addEventListener('click', function () { self._closePopover(); self._restoreRange(); apply(c); });
      wrap.appendChild(sw);
    });
    var more = make('div', { class: 'aurora-palette-custom' }, [
      make('button', { type: 'button', text: this.t('moreColours') })
    ]);
    more.firstChild.addEventListener('mousedown', function (e) { e.preventDefault(); });
    more.firstChild.addEventListener('click', function () {
      self._pickColorNative(function (c) { self._closePopover(); self._restoreRange(); apply(c); }, start);
    });
    wrap.appendChild(more);
    var clear = make('button', { type: 'button', text: this.t('clear') });
    clear.addEventListener('mousedown', function (e) { e.preventDefault(); });
    clear.addEventListener('click', function () { self._closePopover(); self._restoreRange(); apply(null); });
    more.appendChild(clear);
    return wrap;
  };

  /** Colours from the options array and from data-aurora-colors on the host (comma or JSON list). */
  P._customColors = function () {
    var out = (this.options.colors || []).slice();
    var raw = this.container.getAttribute('data-aurora-colors');
    if (raw) {
      var extra = [];
      try { extra = JSON.parse(raw); } catch (e) { extra = raw.split(','); }
      extra.forEach(function (c) { c = String(c).trim(); if (c && out.indexOf(c) < 0) out.push(c); });
    }
    return out;
  };

  /** Native colour picker: a hidden <input type=color> is clicked and its change event is passed on. */
  /** Shows the colour at the caret on the text and background colour buttons; the tooltip still names the function. */
  P._updateColourBars = function () {
    if (!this.toolbar || !this.getColorAtCaret) return;
    var c;
    try { c = this.getColorAtCaret(); } catch (e) { return; }
    var self = this;
    this.toolbar.querySelectorAll('.aurora-btn-color').forEach(function (btn) {
      var bar = btn.querySelector('.aurora-swatch-bar');
      if (!bar) return;
      var name = btn.getAttribute('data-cmd');
      var cmd = self.commands.get(name);
      var fallback = (cmd && cmd.swatch) || '#888888';
      var colour = name === 'foreColor' ? (c.text || fallback) : (c.background || fallback);
      if (bar.getAttribute('data-colour') !== colour) {
        bar.setAttribute('data-colour', colour);
        bar.style.background = colour;
      }
    });
  };

  P._pickColorNative = function (cb, start) {
    var input = this.colorInput;
    input.value = start || '#000000';
    input.onchange = null;
    input.oninput = null;
    input.addEventListener('change', function onChange() {
      input.removeEventListener('change', onChange);
      cb(input.value);
    });
    input.click();
  };

  /* ---------- context menu ---------- */

  P._closeContextMenu = function () {
    if (this._openMenu) {
      if (this._openMenu.parentNode) this._openMenu.parentNode.removeChild(this._openMenu);
      this._openMenu = null;
    }
    document.removeEventListener('mousedown', this._menuOutside, true);
    document.removeEventListener('keydown', this._menuKey, true);
  };

  /** Opens a context menu at x,y. items: [{label, run, disabled} | {sep:true} | {title} | {node}] */
  P.openContextMenu = function (x, y, items) {
    this._closeContextMenu();
    var self = this;
    // A menu may only hold menu items. A menu that also holds controls (font, size, colour inputs)
    // is a group of controls, so it gets role=group rather than role=menu.
    var hasControls = items.some(function (it) { return !!it.node; });
    var menu = make('div', { class: 'aurora-contextmenu', role: hasControls ? 'region' : 'menu', 'aria-label': 'Editor menu', 'data-aurora-menu': this.uid });
    // The menu sits on <body>, outside the editor, so it carries the editor's theme class to get the same colours.
    menu.classList.add(this._panelTheme());
    if (this._panelDirection) this._panelDirection(menu);
    items.forEach(function (it) {
      // A separator only divides two items: skip one at the start or end, or next to another separator.
      if (it.sep) { if (menu.children.length && menu.lastChild.tagName !== 'HR') menu.appendChild(make('hr')); return; }
      if (it.title) { menu.appendChild(make('div', { class: 'aurora-cm-title', role: 'presentation', text: self.t(it.title) })); return; }
      if (it.node) { menu.appendChild(make('div', { class: 'aurora-cm-row', role: 'group', 'aria-label': it.label ? self.t(it.label) : undefined }, [it.node])); return; }
      // role=menuitem only inside a real menu; in a control group these are plain buttons.
      var keys = it.shortcut ? self._shortcutLabel(it.shortcut) : '';
      var attrs = hasControls ? { type: 'button' } : { type: 'button', role: 'menuitem' };
      if (it.shortcut) attrs['aria-keyshortcuts'] = self._ariaKeys(it.shortcut);
      var btn = make('button', attrs, [make('span', { class: 'aurora-cm-label', text: it.label })].concat(keys ? [make('kbd', { class: 'aurora-cm-kbd', text: keys })] : []));
      if (it.disabled) btn.disabled = true;
      btn.addEventListener('click', function () {
        self._closeContextMenu();
        if (typeof it.run === 'function') it.run.call(self, self);
        self.afterEdit();
      });
      menu.appendChild(btn);
    });
    // The menu lives on <body> with fixed positioning: the editor root is position:relative,
    // and a menu inside it would be clipped by overflow and offset by the root's position.
    menu.style.position = 'fixed';
    document.body.appendChild(menu);
    this._openMenu = menu;
    var rr = menu.getBoundingClientRect();
    var left = Math.min(x, window.innerWidth - rr.width - 8);
    var top = Math.min(y, window.innerHeight - rr.height - 8);
    menu.style.left = Math.max(4, left) + 'px';
    menu.style.top = Math.max(4, top) + 'px';
    this._menuOutside = function (e) { if (!menu.contains(e.target)) self._closeContextMenu(); };
    // Arrow keys, Home and End move focus between the menu's enabled buttons, the same way the
    // mention and slash lists move their selection. Focus wraps at the ends. Escape closes the menu.
    this._menuKey = function (e) {
      if (e.key === 'Escape') { self._closeContextMenu(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
      var btns = Array.prototype.filter.call(menu.querySelectorAll('button'), function (b) { return !b.disabled; });
      if (!btns.length) return;
      e.preventDefault();
      var i = btns.indexOf(document.activeElement);
      var next;
      if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = btns.length - 1;
      else if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % btns.length;
      else next = i < 0 ? btns.length - 1 : (i - 1 + btns.length) % btns.length;
      btns[next].focus();
    };
    // Listen at once, so Escape and a click outside work even before the next task runs.
    document.addEventListener('mousedown', self._menuOutside, true);
    document.addEventListener('keydown', self._menuKey, true);
    var firstBtn = menu.querySelector('button:not([disabled])');
    if (firstBtn) firstBtn.focus();
    return menu;
  };

  /** Plugins add context-menu entries: fn(target, editor) => items array. */
  P.addContextMenuHook = function (fn) { this._contextHooks.push(fn); };

  P._onContextMenu = function (e) {
    if (!this.options.contextMenu || this.mode !== 'wysiwyg') return;
    e.preventDefault();
    // Locked: only print and fullscreen. No edit, table, font, colour or plugin entries.
    if (this._locked) { this._contextMenuLocked(e); return; }
    var self = this;
    var target = e.target;
    var items = [];
    // Footnote references and the generated notes list are owned by the footnotes plugin,
    // not the link tools, even though they contain <a> elements.
    var footnoteArea = !!(target.closest && target.closest('sup.footnote-ref, section.footnotes'));
    var media = target.closest ? target.closest('img,video,audio,a,td,th') : null;
    if (media && !this.editable.contains(media)) media = null;
    this._ctxTarget = media;
    if (media) {
      // Put the caret in the element so commands act on it.
      var r = document.createRange();
      r.selectNode(media);
      this._savedRange = r;
    }
    var tag = media ? media.nodeName : null;
    var fnLink = tag === 'A' && footnoteArea;
    var removeMedia = { label: this.t('removeMedia'), run: function () {
      // An image goes through the shared removal path: its frame, its caption and the caret.
      if (tag === 'IMG' && self._removeImage(media)) return;
      media.parentNode && media.parentNode.removeChild(media);
      if (tag === 'VIDEO' || tag === 'AUDIO') self._sweepFigures();
    } };
    if (tag === 'IMG') {
      items.push({ title: 'imageTools' });
      items.push({ label: this.t('editImage'), run: function () { this.openModal('image', { target: media }); } });
      items.push(removeMedia, { node: this._imageAltRow(media) });
    } else if (tag === 'A' && !fnLink) {
      items.push({ title: 'linkTools' });
      items.push({ label: this.t('editLink') || this.t('link'), shortcut: this._cmdShortcut('link'), run: function () { this.openModal('link', { target: media }); } });
      items.push({ label: this.t('openLink'), run: function () {
        // Re-check the scheme here: a plugin or host may have changed the href after the last sanitise.
        var raw = media.getAttribute('href');
        var href = raw ? String(raw).replace(/[\u0000-\u001F\u007F\s]+/g, '') : '';
        var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href);
        if (!href || (scheme && !/^(https?|mailto|tel|sms)$/i.test(scheme[1]))) return;
        window.open(raw, '_blank', 'noopener');
      } });
      items.push({ label: this.t('unlink'), run: function () { unwrapEl(media); } });
    } else if (tag === 'VIDEO' || tag === 'AUDIO') {
      var kind = tag === 'VIDEO' ? 'video' : 'audio';
      items.push({ title: 'mediaTools' });
      items.push({ label: this.t(kind === 'video' ? 'editVideo' : 'editAudio'), run: function () { this.openModal(kind, { target: media }); } });
      items.push(removeMedia);
    }
    if (tag === 'TD' || tag === 'TH' || (this._tableAt && this._tableAt())) {
      var st = (this._setCaretFromEvent(e), this._tableState());
      if (st) items = items.concat(this._tableMenuItems(st));
    }
    // Text formatting group: only for clicks on text. An image, video, audio or link
    // menu shows just its own items, so font and colour controls are left out.
    var onMedia = tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || (tag === 'A' && !fnLink) || footnoteArea;
    var isTableCell = tag === 'TD' || tag === 'TH';
    if (!onMedia && !isTableCell) {
      items.push({ sep: true });
      items.push({ title: 'textTools' });
      items.push({ node: this._fontRow() });
      items.push({ label: this.t('foreColor'), run: function () { this._pickColorNative(function (c) { self.applyInlineStyle('color', c); }); } });
      items.push({ label: this.t('clear'), shortcut: this._cmdShortcut('clear'), run: function () { this.clearFormatting(); } });
    }
    // plugin entries
    this._contextHooks.forEach(function (fn) {
      try {
        var extra = fn.call(self, media || target, self);
        if (extra && extra.length) { items.push({ sep: true }); items = items.concat(extra); }
      } catch (err) { console.error('AuroraDocs context hook failed:', err); }
    });
    if (!items.length) return;
    e.preventDefault();
    this.openContextMenu(e.clientX, e.clientY, items);
  };

  /** The context menu for a locked editor: print and full screen, and nothing that edits. */
  P._contextMenuLocked = function (e) {
    var self = this;
    var items = [
      { label: this.t('print'), shortcut: self._cmdShortcut('print'), run: function () { self.print(); } },
      { label: this.t('fullscreen'), shortcut: self._cmdShortcut('fullscreen'), run: function () { self._runCommand(self.commands.get('fullscreen'), null); } }
    ];
    this.openContextMenu(e.clientX, e.clientY, items);
  };

  function unwrapEl(el) {
    var p = el.parentNode;
    while (el.firstChild) p.insertBefore(el.firstChild, el);
    p.removeChild(el);
  }

  P._setCaretFromEvent = function (e) {
    var range = null;
    if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(e.clientX, e.clientY);
    if (range && this.editable.contains(range.startContainer)) this._savedRange = range;
  };

  P._imageAltRow = function (img) {
    var self = this;
    var box = make('div');
    var row = make('div', { class: 'aurora-cm-row' }, [make('span', { text: this.t('alt') })]);
    var input = make('input', { type: 'text', value: img.getAttribute('alt') || '', 'aria-label': this.t('alt'), style: { width: '120px' } });
    input.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    input.addEventListener('keydown', function (e) { e.stopPropagation(); });
    input.addEventListener('change', function () {
      img.setAttribute('alt', input.value.trim());
      img.removeAttribute('data-decorative');   // a description makes it no longer decorative
      self.afterEdit();
    });
    row.appendChild(input);
    // Decorative pictures carry alt="" and the flag the accessibility check reads; the dialog
    // offers the same switch, so the two surfaces agree.
    var dec = make('input', { type: 'checkbox' });
    dec.checked = img.getAttribute('data-decorative') === 'true';
    dec.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    dec.addEventListener('keydown', function (e) { e.stopPropagation(); });
    dec.addEventListener('change', function () {
      if (dec.checked) {
        img.setAttribute('alt', '');
        img.setAttribute('data-decorative', 'true');
        input.value = '';
        input.disabled = true;
      } else {
        img.removeAttribute('data-decorative');
        input.disabled = false;
      }
      self.afterEdit();
    });
    input.disabled = dec.checked;
    box.appendChild(row);
    box.appendChild(make('div', { class: 'aurora-cm-row' }, [
      make('label', { class: 'aurora-cm-check' }, [dec, document.createTextNode(this.t('decorative'))])
    ]));
    return box;
  };

  /** Font style, size and unit row for the context menu and the toolbar popover. */
  P._fontRow = function () {
    var self = this;
    var row = make('div', { class: 'aurora-cm-row' });
    var fam = make('select', { 'aria-label': this.t('fontStyle') });
    (this.options.fonts || []).forEach(function (f) { fam.appendChild(make('option', { value: f.family, text: f.name })); });
    var size = make('input', { type: 'number', min: '1', step: '1', value: '16', 'aria-label': this.t('size') });
    var unit = make('select', { 'aria-label': this.t('fontUnit') });
    (this.options.fontUnits || ['px']).forEach(function (u) { unit.appendChild(make('option', { value: u, text: u })); });
    var apply = make('button', { type: 'button', text: this.t('applyFont') });
    [fam, size, unit].forEach(function (c) {
      c.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      c.addEventListener('keydown', function (e) { e.stopPropagation(); });
    });
    apply.addEventListener('click', function () {
      self._closeContextMenu();
      self._restoreRange();
      if (fam.value) self.applyInlineStyle('font-family', fam.value);
      if (size.value) self.applyInlineStyle('font-size', size.value + unit.value);
    });
    row.appendChild(fam); row.appendChild(size); row.appendChild(unit); row.appendChild(apply);
    return row;
  };

  P._tableMenuItems = function (st) {
    if (!AuroraDocs.hasTables) return [];   // lite build: no table operations
    var self = this;
    var run = function (fn, arg) { return function () { fn.call(self, arg); }; };
    return [
      { title: 'tableTools' },
      { label: this.t('insertRowAbove'), run: run(this.tableInsertRow, 'above') },
      { label: this.t('insertRowBelow'), run: run(this.tableInsertRow, 'below') },
      { label: this.t('insertColLeft'), run: run(this.tableInsertColumn, 'left') },
      { label: this.t('insertColRight'), run: run(this.tableInsertColumn, 'right') },
      { label: this.t('deleteRow'), run: run(this.tableDeleteRow) },
      { label: this.t('deleteCol'), run: run(this.tableDeleteColumn) },
      { sep: true },
      { title: 'cellTools' },
      { label: this.t('mergeRight'), run: run(this.tableMerge, 'right') },
      { label: this.t('mergeDown'), run: run(this.tableMerge, 'down') },
      { label: this.t('mergeSelection'), run: run(this.tableMerge, 'selection') },
      { label: this.t('splitCell'), run: run(this.tableSplit) },
      { sep: true },
      { label: (st.hasThead && st.inThead ? '✓ ' : '') + this.t('toggleHead'), run: run(this.tableToggleSection, 'thead') },
      { label: (st.hasTfoot && st.inTfoot ? '✓ ' : '') + this.t('toggleFoot'), run: run(this.tableToggleSection, 'tfoot') },
      { sep: true },
      { label: this.t('sortAscending'), run: run(this.tableSort, 'asc') },
      { label: this.t('sortDescending'), run: run(this.tableSort, 'desc') },
      { label: this.t('deleteTable'), run: run(this.tableDelete) },
      { sep: true }
    ];
  };

  /* ---------- keyboard ---------- */

  P._onRootKeydown = function (e) {
    if (this._destroyed) return;
    if (e.key === 'Escape') { this._closePopover(); this._closeContextMenu(); }
    if (this._onMenuBarKey(e)) return;
    if (!this.options.shortcuts || this.options.shortcuts.enabled === false) return;
    var combo = AuroraDocs.eventCombo(e);
    if (!combo) return;
    var self = this;
    var keys = (this.options.shortcuts && this.options.shortcuts.keys) || {};
    var hit = null;
    this.commands.forEach(function (cmd) {
      if (hit || self.features[cmd.name] === false || cmd.disabledShortcut) return;
      var sc = keys[cmd.name] || cmd.shortcut;
      if (sc && AuroraDocs.normaliseCombo(sc) === combo) hit = cmd;
    });
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
      if (this.mode === 'code' && !hit.handlesCode && !hit.codeFallback) return;
      if (this._lockBlocks(hit)) return;
      this._runCommand(hit, null);
      return;
    }
    for (var i = 0; i < this._extraKeys.length; i++) {
      if (this._extraKeys[i].combo === combo) {
        e.preventDefault();
        this._extraKeys[i].fn.call(this, e, this);
        return;
      }
    }
  };

  P._onEditorKeydown = function (e) {
    // Alt+Arrow moves between table cells without leaving the keyboard or changing the text.
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      if (this._tableMoveCell && this._tableMoveCell(e.key)) { e.preventDefault(); return; }
    }
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    // A slash or mention list is open: Tab picks its highlighted item (the plugin handles it), so do not indent.
    if (document.querySelector('.aurora-slash-list, .aurora-mention-list')) return;
    var cell = null, node = this._currentRange() && this._currentRange().startContainer;
    var n = node && (node.nodeType === 1 ? node : node.parentNode);
    while (n && n !== this.editable) {
      if (n.nodeName === 'TD' || n.nodeName === 'TH') { cell = n; break; }
      n = n.parentNode;
    }
    if (cell) {
      e.preventDefault();
      var table = cell.parentNode.parentNode.nodeName === 'TABLE' ? cell.parentNode.parentNode : cell.parentNode.parentNode.parentNode;
      var cells = Array.prototype.slice.call(table.querySelectorAll('td,th'));
      var idx = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
      if (idx < 0) return;
      if (idx >= cells.length) {
        this._closePopover();
        this.tableInsertRow('below');
        cells = Array.prototype.slice.call(table.querySelectorAll('td,th'));
        idx = cells.length - table.rows[table.rows.length - 1].cells.length;
      }
      var target = cells[idx];
      var r = document.createRange();
      r.selectNodeContents(target);
      r.collapse(true);
      this._setSelectionRange(r);
      return;
    }
    var block = this._selectedBlocks()[0];
    if (block && block.nodeName === 'LI') {
      e.preventDefault();
      this._changeIndent(e.shiftKey ? -1 : 1);
      return;
    }
    if (!e.shiftKey) {
      e.preventDefault();
      this.insertNode(document.createTextNode('\u00A0\u00A0\u00A0\u00A0'));
    }
  };

  /* ---------- command palette ---------- */

  /** Every runnable command, including ones hidden from a toolbar, with its group and shortcut. */
  P._paletteCommands = function () {
    var self = this;
    var out = [];
    this.commands.forEach(function (cmd) {
      if (cmd.name === 'commandPalette' || self.features[cmd.name] === false) return;
      if (typeof cmd.run !== 'function' && typeof cmd.popover !== 'function') return;
      if (typeof cmd.enabled === 'function') {
        try { if (!cmd.enabled.call(cmd, self)) return; } catch (e) { /* an enabled check must not break search */ }
      }
      out.push(cmd);
    });
    return out;
  };

  P.openCommandPalette = function () {
    if (this._destroyed) return;
    if (this._palette) { this._palette.input.focus(); return; }
    this._saveSelectionForUI();
    var self = this;
    var returnFocus = document.activeElement;
    var commands = this._paletteCommands();
    var recent = this._paletteRecent || [];
    var overlay = make('div', { class: 'aurora-palette-overlay' });
    var panel = make('div', { class: 'aurora-command-palette ' + this._panelTheme(),
      role: 'dialog', 'aria-modal': 'true', 'aria-label': this.t('commandPalette') });
    if (this._panelDirection) this._panelDirection(panel);
    var input = make('input', { type: 'search', class: 'aurora-command-search', placeholder: this.t('commandPalettePlaceholder'),
      'aria-label': this.t('commandPalette'), role: 'combobox', 'aria-expanded': 'true', 'aria-autocomplete': 'list',
      'aria-haspopup': 'listbox', 'aria-controls': 'aurora-command-list-' + this.uid });
    var hint = make('div', { class: 'aurora-command-hint', text: this.t('commandPaletteHint') });
    var list = make('div', { class: 'aurora-command-list', role: 'listbox', id: 'aurora-command-list-' + this.uid });
    var empty = make('div', { class: 'aurora-command-empty', role: 'status', text: this.t('commandPaletteEmpty'), hidden: true });
    panel.appendChild(input); panel.appendChild(hint); panel.appendChild(list); panel.appendChild(empty);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    this._palette = { overlay: overlay, panel: panel, input: input, list: list, empty: empty, items: [], active: 0 };
    var close = function (restore) {
      if (!self._palette) return;
      document.removeEventListener('mousedown', outside, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      self._palette = null;
      if (restore && returnFocus && returnFocus.focus) returnFocus.focus();
    };
    var outside = function (e) { if (!panel.contains(e.target)) close(true); };
    var run = function (cmd) {
      if (!cmd) return;
      close(false);
      self._paletteRecent = ([cmd.name].concat(self._paletteRecent || [])).filter(function (n, i, a) { return a.indexOf(n) === i; }).slice(0, 6);
      self._runCommand(cmd, null);
    };
    var draw = function () {
      var q = String(input.value || '').toLowerCase().trim();
      var all = commands.slice();
      if (!q) all.sort(function (a, b) {
        var ai = recent.indexOf(a.name), bi = recent.indexOf(b.name);
        if (ai < 0 && bi < 0) return 0;
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      });
      var shown = all.filter(function (cmd) {
        if (!q) return true;
        var label = self.t(cmd.label || cmd.name);
        var group = self._groupLabel(cmd.ribbonGroup || cmd.group);
        var sc = self._shortcutFor(cmd);
        return (label + ' ' + cmd.name + ' ' + group + ' ' + (sc ? self._shortcutLabel(sc) : '')).toLowerCase().indexOf(q) >= 0;
      });
      list.textContent = '';
      self._palette.items = shown;
      empty.hidden = shown.length > 0;
      list.hidden = !shown.length;
      input.setAttribute('aria-expanded', String(shown.length > 0));
      if (self._palette.active >= shown.length) self._palette.active = 0;
      shown.forEach(function (cmd, i) {
        var label = self.t(cmd.label || cmd.name);
        var sc = self._shortcutFor(cmd);
        var row = make('div', { class: 'aurora-command-row', role: 'option', id: 'aurora-command-' + self.uid + '-' + i,
          'aria-selected': String(i === self._palette.active), 'data-cmd': cmd.name });
        var ic = self._iconNode(cmd.icon || cmd.name);
        if (ic) row.appendChild(ic);
        else row.setAttribute('data-icon-name', iconKey(cmd.icon || cmd.name));
        row.appendChild(make('span', { class: 'aurora-command-label', text: label }));
        row.appendChild(make('span', { class: 'aurora-command-group', text: self._groupLabel(cmd.ribbonGroup || cmd.group) }));
        if (sc) row.appendChild(make('kbd', { class: 'aurora-command-kbd', text: self._shortcutLabel(sc) }));
        row.addEventListener('mouseenter', function () { self._palette.active = i; syncActive(); });
        row.addEventListener('mousedown', function (e) { e.preventDefault(); });
        row.addEventListener('click', function () { run(cmd); });
        list.appendChild(row);
      });
      if (list.querySelector('[data-icon-name]')) self._hydrateIcons([list]);
      syncActive();
    };
    var syncActive = function () {
      if (!self._palette) return;
      var rows = list.querySelectorAll('.aurora-command-row');
      for (var i = 0; i < rows.length; i++) rows[i].setAttribute('aria-selected', String(i === self._palette.active));
      var active = rows[self._palette.active];
      if (active) {
        input.setAttribute('aria-activedescendant', active.id);
        if (active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    };
    input.addEventListener('input', draw);
    input.addEventListener('keydown', function (e) {
      var items = self._palette ? self._palette.items : [];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        self._palette.active = (self._palette.active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        syncActive();
      } else if (e.key === 'Enter') {
        e.preventDefault(); run(items[self._palette ? self._palette.active : 0]);
      } else if (e.key === 'Escape') {
        e.preventDefault(); close(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
      }
    });
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    draw();
    input.focus();
  };

  /* ---------- code view ---------- */

  // Mode files that a CodeMirror mode needs before it can register. Each file loads after the ones before it.
  var MODE_DEPS = {
    htmlmixed: ['xml/xml.js', 'javascript/javascript.js', 'css/css.js', 'htmlmixed/htmlmixed.js'],
    xml: ['xml/xml.js'],
    javascript: ['javascript/javascript.js'],
    css: ['css/css.js'],
    markdown: ['markdown/markdown.js'],
    python: ['python/python.js'],
    sql: ['sql/sql.js'],
    clike: ['clike/clike.js'],
    php: ['xml/xml.js', 'javascript/javascript.js', 'css/css.js', 'htmlmixed/htmlmixed.js', 'clike/clike.js', 'php/php.js']
  };
  var modeLoads = Object.create(null);

  /** Load a CodeMirror mode (and its dependencies) from the same folder as codemirror.js. */
  function loadCodeMirrorMode(cfg, mode) {
    var files = MODE_DEPS[mode];
    if (!files) {
      console.warn('AuroraDocs: no loader entry for CodeMirror mode "' + mode + '"; add it to MODE_DEPS in js/aurora-ui.js.');
      return Promise.resolve();
    }
    if (!cfg.codeMirrorSrc) return Promise.resolve();
    if (modeLoads[mode]) return modeLoads[mode];
    // codemirror.js lives in .../lib/; the modes live in .../mode/<name>/.
    var base = String(cfg.codeMirrorSrc).replace(/\/lib\/codemirror(\.min)?\.js([?#].*)?$/, '/mode/');
    modeLoads[mode] = files.reduce(function (chain, file) {
      return chain.then(function () {
        return new Promise(function (resolve) {
          var s = document.createElement('script');
          s.src = base + file;
          s.onload = resolve;
          s.onerror = function () { console.warn('AuroraDocs: CodeMirror mode failed to load: ' + file); resolve(); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    return modeLoads[mode];
  }

  P._ensureSource = function () {
    var self = this;
    var cfg = this.options.codeView || {};
    if (!cfg.codeMirror || this._sourceAdapter) return Promise.resolve();
    return loadCodeMirror(cfg).then(function (CM) {
      if (!CM) { console.warn('AuroraDocs: CodeMirror not available, using textarea.'); return null; }
      return loadCodeMirrorMode(cfg, cfg.mode || 'htmlmixed').then(function () { return CM; });
    }).then(function (CM) {
      if (!CM) return;
      var cm = CM(self.cmHost, {
        value: '', mode: cfg.mode || 'htmlmixed', lineNumbers: true, lineWrapping: true,
        tabSize: 2, indentUnit: 2
      });
      // Sizing (fill the code area, wrap, no sideways scroll) is set in css/auroradocs.css.
      self._sourceAdapter = {
        kind: 'codemirror', instance: cm,
        get: function () { return cm.getValue(); },
        // Loading text into the source view is not an edit, so it must not mark the document dirty.
        set: function (v) { self._sourceWriting = true; try { cm.setValue(v); } finally { self._sourceWriting = false; } },
        replace: function (v) { cm.replaceSelection(v); },
        focus: function () { cm.focus(); },
        // CodeMirror measures its gutter and text while hidden, which gives a 0px gutter, so
        // the line numbers sit under the text. Refresh once the host is visible again.
        show: function (on) {
          self.cmHost.hidden = !on;
          if (on) cm.refresh();
        },
        destroy: function () { cm.toTextArea && cm.toTextArea(); }
      };
      cm.on('change', function () { if (!self._sourceWriting) self.afterEdit(); });
    });
  };

  function loadCodeMirror(cfg) {
    if (window.CodeMirror) return Promise.resolve(window.CodeMirror);
    if (!cfg.codeMirrorSrc) return Promise.resolve(null);
    return new Promise(function (resolve) {
      if (cfg.codeMirrorCss) {
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = cfg.codeMirrorCss;
        document.head.appendChild(link);
      }
      var s = document.createElement('script');
      s.src = cfg.codeMirrorSrc;
      s.onload = function () { resolve(window.CodeMirror || null); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    }).then(function (CM) {
      if (CM && !CM.defineMode) return CM;
      return CM;
    });
  }

  P._sourceGet = function () {
    if (this._sourceAdapter && this.mode === 'code') return this._sourceAdapter.get();
    return this.sourceArea.value;
  };
  P._sourceSet = function (v) {
    if (this._sourceAdapter) this._sourceAdapter.set(v);
    else this.sourceArea.value = v;
  };
  P._sourceShow = function (on) {
    this.sourceArea.hidden = !on || !!this._sourceAdapter;
    if (this._sourceAdapter) this._sourceAdapter.show(on);
    else this.sourceArea.hidden = !on;
  };
  P._sourceFocus = function () {
    if (this._sourceAdapter) this._sourceAdapter.focus();
    else this.sourceArea.focus();
  };
  P._sourceReplaceSelection = function (html) {
    if (this._sourceAdapter) { this._sourceAdapter.replace(html); return; }
    var ta = this.sourceArea;
    var s = ta.selectionStart, e = ta.selectionEnd;
    ta.value = ta.value.slice(0, s) + html + ta.value.slice(e);
    ta.selectionStart = ta.selectionEnd = s + html.length;
  };
  /** Code-view helpers: wrap the selected source text in open/close tags. */
  P._sourceWrap = function (open, close) {
    if (this._sourceAdapter) {
      var cm = this._sourceAdapter.instance;
      cm.replaceSelection(open + cm.getSelection() + close);
      return;
    }
    var ta = this.sourceArea;
    var s = ta.selectionStart, e = ta.selectionEnd;
    var sel = ta.value.slice(s, e);
    ta.value = ta.value.slice(0, s) + open + sel + close + ta.value.slice(e);
    ta.selectionStart = s + open.length;
    ta.selectionEnd = s + open.length + sel.length;
    ta.focus();
    this.afterEdit();
  };

  // Code view: Tab inserts spaces (and Shift+Tab does nothing special)
  P._bindSourceKeys = function () {
    var self = this;
    this.sourceArea.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        var ta = self.sourceArea, s = ta.selectionStart, en = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + 2;
        self.afterEdit();
      }
    });
  };
  var _origBind = P._bindEvents;
  P._bindEvents = function () { _origBind.call(this); this._bindSourceKeys(); this._setupTouchSelection(); this._setupRibbonCustomize(); this._setupKeyTips(); };

  /** A small Format button above a touch selection opens the existing context menu as a bottom sheet. */
  P._setupTouchSelection = function () {
    if (this.options.touchSelection === false || !window.matchMedia) return;
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    var self = this;
    var button = make('button', { type: 'button', class: 'aurora-touch-selection', text: this.t('groupInline') });
    button.hidden = true;
    button.addEventListener('mousedown', function (e) { e.preventDefault(); });
    button.addEventListener('click', function () {
      // The button can take focus on touch, collapsing the live selection; use the range saved
      // when the button was placed so formatting still targets the text the writer selected.
      var range = self._touchSelectionRange;
      if (!range || range.collapsed) {
        var sel = window.getSelection();
        range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
      }
      if (!range || range.collapsed) return;
      self._savedRange = range.cloneRange();
      var rect = range.getBoundingClientRect();
      var items = [
        { label: self.t('bold'), run: function () { self._restoreRange(); self.exec('bold'); } },
        { label: self.t('italic'), run: function () { self._restoreRange(); self.exec('italic'); } },
        { label: self.t('underline'), run: function () { self._restoreRange(); self.exec('underline'); } },
        { label: self.t('clear'), run: function () { self._restoreRange(); self.exec('clear'); } },
        { label: self.t('link'), run: function () { self._restoreRange(); self.openModal('link'); } }
      ];
      self.openContextMenu(rect.left, rect.bottom + 6, items);
      button.hidden = true;
    });
    this.root.appendChild(button);
    this._touchFormatButton = button;
    var place = function () {
      if (self._destroyed || self._locked) { button.hidden = true; return; }
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !self.editable.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        button.hidden = true; return;
      }
      var rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) { button.hidden = true; return; }
      self._touchSelectionRange = sel.getRangeAt(0).cloneRange();
      var box = self.root.getBoundingClientRect();
      button.hidden = false;
      // The format bar from `selectionToolbar` sits above the selection, so the Format action sits
      // below it instead of on top of it.
      button.style.left = Math.max(4, Math.min(rect.left - box.left + self.root.scrollLeft, self.root.clientWidth - 70)) + 'px';
      button.style.top = Math.max(4, rect.bottom - box.top + self.root.scrollTop + 6) + 'px';
    };
    document.addEventListener('selectionchange', place);
    this.on('destroy', function () { document.removeEventListener('selectionchange', place); });
  };

  /** The table or link under the caret, for the contextual mini bar. */
  P._contextAtCaret = function () {
    if (this.mode !== 'wysiwyg' || this._readOnly || this._locked) return null;
    var r = this._currentRange();
    if (!r) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    var table = n && n.closest ? n.closest('table') : null;
    if (table && this.editable.contains(table)) return { type: 'table', node: table };
    var link = this._linkAtCaret && this._linkAtCaret();
    if (link && this.editable.contains(link)) return { type: 'link', node: link };
    return null;
  };

  P._placeFloating = function (el, rect) {
    if (!rect || (!rect.width && !rect.height)) { el.hidden = true; return; }
    var box = this.root.getBoundingClientRect();
    el.hidden = false;
    el.style.left = Math.max(4, Math.min(rect.left - box.left + this.root.scrollLeft, this.root.clientWidth - el.offsetWidth - 4)) + 'px';
    el.style.top = Math.max(4, rect.top - box.top + this.root.scrollTop - el.offsetHeight - 8) + 'px';
  };

  /** A phone-sized floating format bar above the selection, on a touch screen too. */
  P._setupSelectionToolbar = function () {
    if (this.options.selectionToolbar === false) return;
    var self = this;
    var bar = make('div', { class: 'aurora-selection-toolbar', role: 'toolbar', 'aria-label': this.t('groupInline') });
    bar.hidden = true;
    ['bold', 'italic', 'underline', 'link', 'clear'].forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd) return;
      var btn = self._buildControl(cmd);
      if (btn) bar.appendChild(btn);
    });
    this.root.appendChild(bar);
    this._selectionBar = bar;
    var frame = 0;
    var place = function () {
      if (self._destroyed || frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        if (self._locked || self._readOnly || self._modals.length || self._openPopover) { bar.hidden = true; return; }
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !self.editable.contains(sel.getRangeAt(0).commonAncestorContainer)) { bar.hidden = true; return; }
        // A touch tap on the bar can collapse the live selection, so the bar acts on the range it
        // was placed over, not on whatever is left when the command runs.
        self._savedRange = sel.getRangeAt(0).cloneRange();
        self._placeFloating(bar, sel.getRangeAt(0).getBoundingClientRect());
      });
    };
    var hide = function () { bar.hidden = true; };
    document.addEventListener('selectionchange', place);
    window.addEventListener('scroll', hide, true);
    this.on('destroy', function () {
      document.removeEventListener('selectionchange', place);
      window.removeEventListener('scroll', hide, true);
      if (frame) cancelAnimationFrame(frame);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    });
  };

  /** A caret mini bar for table cells and links, using the commands already registered for both. */
  P._setupContextTools = function () {
    if (this.options.contextualTools === false || !window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    var self = this;
    var bar = make('div', { class: 'aurora-context-tools', role: 'toolbar', 'aria-label': this.t('contextTools') });
    bar.hidden = true;
    this.root.appendChild(bar);
    this._contextBar = bar;
    var frame = 0;
    var place = function () {
      if (self._destroyed || frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        if (self._modals.length || self._openPopover) { bar.hidden = true; return; }
        var context = self._contextAtCaret();
        if (!context) { bar.hidden = true; return; }
        var names = context.type === 'link' ? ['linkEdit', 'unlink']
          : ['tableRowAbove', 'tableRowBelow', 'tableColLeft', 'tableColRight', 'tableRowDelete', 'tableColDelete'];
        var wanted = names.map(function (n) { return self.commands.get(n); }).filter(Boolean);
        if (!wanted.length) { bar.hidden = true; return; }
        if (bar.getAttribute('data-context') !== context.type || bar.children.length !== wanted.length) {
          bar.textContent = '';
          bar.setAttribute('data-context', context.type);
          wanted.forEach(function (cmd) { var btn = self._buildControl(cmd); if (btn) bar.appendChild(btn); });
        }
        // Table actions are drawn as text until their icons arrive; fill them in place.
        if (bar.querySelector('[data-icon-name]')) self._hydrateIcons([bar]);
        var r = context.type === 'link' ? context.node.getBoundingClientRect()
          : (context.node.querySelector('td,th') || context.node).getBoundingClientRect();
        self._placeFloating(bar, r);
      });
    };
    var hide = function () { bar.hidden = true; };
    this._refreshContextBar = place;
    document.addEventListener('selectionchange', place);
    window.addEventListener('scroll', hide, true);
    this.on('destroy', function () {
      document.removeEventListener('selectionchange', place);
      window.removeEventListener('scroll', hide, true);
      if (frame) cancelAnimationFrame(frame);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      self._refreshContextBar = null;
    });
  };

  /** Wrap clicks on code view for toolbar commands are routed by _runCommand. */
  var _origBind2 = P._bindEvents;
  P._bindEvents = function () {
    _origBind2.call(this);
    this._setupSelectionToolbar();
    this._setupContextTools();
    this._setupIconRecovery();
    // In place before the first card, so the region is not new when the message arrives. The last
    // editor with toasts takes it away again.
    if (this.options.toasts) toastManager(this);
  };
  AuroraDocs.loadCodeMirror = loadCodeMirror;
})(window.AuroraDocs);




/* ===== aurora-modals.js ===== */
/* AuroraDocs — modal system.
 * Two engines build the same dialog markup:
 *   aurorabox  — the dialog runs in AuroraBox's inline panel (needs window.AuroraBox);
 *   native     — a built <dialog> with showModal(); also the automatic fallback
 *                when AuroraBox is not loaded, or options.dialog.engine is 'native'.
 * Dialogs are created on demand and removed on close. */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;
  var global = window;
  var seq = 0;   // unique ids across editors on one page, for titles and AuroraBox templates

  /** The control that opened the dialog, if it is still a useful focus target. */
  function activeOpener(self) {
    var a = self && self._commandTrigger && self._commandTrigger.isConnected
      ? self._commandTrigger : document.activeElement;
    if (!a || a.nodeType !== 1 || a === document.body || a === document.documentElement) return null;
    if (a.closest && a.closest('dialog[open], .aurorabox')) return null;
    return a;
  }
  function restoreFocus(self, opener) {
    try {
      if (opener && opener.isConnected && typeof opener.focus === 'function'
          && opener.getClientRects().length) {
        opener.focus({ preventScroll: true });
        if (document.activeElement === opener) return;
      }
    } catch (e) { /* fall back to the editor */ }
    if (self.editable && !self._destroyed) self.editable.focus({ preventScroll: true });
  }

  /** Which engine a dialog uses: 'aurorabox' when AuroraBox is loaded and not forced off. */
  function useAuroraBox(self, dcfg) {
    var engine = (dcfg && dcfg.engine) || (self.options.dialog && self.options.dialog.engine) || 'auto';
    if (engine === 'native') return false;
    if (engine !== 'auto' && engine !== 'aurorabox') return false;
    return !!(global.AuroraBox && typeof global.AuroraBox.open === 'function');
  }

  /** Builds the shared dialog markup: shell, head (title + X), body and foot. */
  /**
   * Marks the controls a dialog has now and watches for more. A plugin builder can return before
   * its form exists (the Templates picker builds fields when a tile is chosen), so a one-time walk
   * after `builder.call()` is not enough.
   */
  function markDialogFields(body) {
    markFieldControls(body);
    if (typeof MutationObserver !== 'function' || !body) return null;
    var observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) markFieldControls(added[j]);
      }
    });
    observer.observe(body, { childList: true, subtree: true });
    return observer;
  }

  function buildShell(self, type, opts, dcfg, tag, extraAttrs) {
    // formStyles: 'editor' opts this dialog out of the host page's form styling; the class is what
    // the stylesheet's re-asserted field skin is scoped to.
    var cls = 'aurora-dialog aurora-theme-' + (self.themeName ? self.themeName() : (self.options.theme === 'dark' ? 'dark' : 'light'));
    if (dcfg.formStyles === 'editor') cls += ' aurora-form-styles-editor';
    // Engines before CSS cascade layers cannot apply the low-priority field skin; the stylesheet
    // repeats it under this class for them.
    if (!(global.CSS && global.CSS.supports && global.CSS.supports('background', 'revert-layer'))) cls += ' aurora-no-layers';
    var attrs = Object.assign({
      class: cls,
      'data-modal': type
    }, extraAttrs || {});
    var dlg = make(tag, attrs);
    // Dialogs live under <body>, so they carry the editor's direction beside its theme.
    if (self._panelDirection) self._panelDirection(dlg);
    // Animation: per-dialog options win over the editor's dialog options.
    var openT = DIALOG_TRANSITIONS.indexOf(dcfg.openTransition) >= 0 ? dcfg.openTransition : 'fade-zoom';
    var closeT = DIALOG_TRANSITIONS.indexOf(dcfg.closeTransition) >= 0 ? dcfg.closeTransition : openT;
    dlg.setAttribute('data-open-transition', openT);
    dlg.setAttribute('data-close-transition', closeT);
    dlg.style.setProperty('--aurora-dlg-duration', Math.max(0, +dcfg.duration || 180) + 'ms');
    var titleId = self.ns + '-modal-' + (++seq) + '-title';
    var head = make('div', { class: 'aurora-dialog-head' });
    var title = make('h3', { id: titleId, text: self.t(opts.title || type + 'Title', opts.titleVars) });
    var close = make('button', { type: 'button', class: 'aurora-close', 'aria-label': self.t('close'), text: '×' });
    head.appendChild(title);
    head.appendChild(close);
    var body = make('div', { class: 'aurora-dialog-body', tabindex: '0', role: 'region', 'aria-labelledby': titleId });
    var foot = make('div', { class: 'aurora-dialog-foot' });
    var box = make('div', { class: 'aurora-dialog-box' });
    box.appendChild(head); box.appendChild(body); box.appendChild(foot);
    dlg.appendChild(box);
    dlg.setAttribute('aria-labelledby', titleId);
    dlg.addEventListener('keydown', function (e) { trapDialogTab(dlg, e); });
    return { dlg: dlg, head: head, body: body, foot: foot, close: close, box: box };
  }

  /**
   * Opens a dialog. Built-in types: image | link | video | audio | table | help | about | filemanager.
   * Plugins can register more with editor.registerModal(type, builder).
   */
  P.openModal = function (type, opts) {
    opts = opts || {};
    var builder = this._modalBuilders && this._modalBuilders[type];
    if (!builder) { this.notify('Unknown modal: ' + type, 'error'); return null; }
    var dcfg = Object.assign({}, this.options.dialog || {}, opts.dialog || {});
    if (useAuroraBox(this, dcfg)) return this._openModalInAuroraBox(type, opts, builder, dcfg);
    return this._openNativeModal(type, opts, builder, dcfg);
  };

  /** Native engine: a <dialog> under document.body, opened with showModal(). */
  P._openNativeModal = function (type, opts, builder, dcfg) {
    var self = this;
    var opener = activeOpener(self);
    var saved = this._currentRange();
    // Dialogs live under document.body, outside the editor root, so they carry the
    // editor's theme class themselves; otherwise the theme variables are undefined.
    var dlg = buildShell(this, type, opts, dcfg, 'dialog', { 'aria-modal': 'true' });
    var body = dlg.body, foot = dlg.foot;

    var api = {
      dialog: dlg.dlg, body: body, foot: foot, editor: this, opts: opts,
      focusTarget: null, focusSelect: false,
      close: function () { self._closeModal(dlg.dlg); },
      setResult: function (v) { dlg.dlg._result = v; }
    };
    dlg.close.addEventListener('click', api.close);
    // Close on backdrop click: a click whose target is the dialog itself (outside the box).
    dlg.dlg.addEventListener('mousedown', function (e) { dlg.dlg._downOnBackdrop = e.target === dlg.dlg; });
    dlg.dlg.addEventListener('click', function (e) {
      if (e.target === dlg.dlg && dlg.dlg._downOnBackdrop) self._closeModal(dlg.dlg);
    });
    // Esc: stop the browser closing it at once, so it closes through the same animated path as the X.
    dlg.dlg.addEventListener('cancel', function (e) { e.preventDefault(); self._closeModal(dlg.dlg); });
    dlg.dlg.addEventListener('close', function () { self._removeModal(dlg.dlg); });

    builder.call(this, api, opts);
    var fieldObserver = markDialogFields(body);
    document.body.appendChild(dlg.dlg);
    this._modals.push({ kind: 'native', dlg: dlg.dlg, close: api.close, range: saved ? saved.cloneRange() : null, opts: opts, fieldObserver: fieldObserver, opener: opener });
    if (this._toastModalHold) this._toastModalHold();
    dlg.dlg.showModal();
    var focusTarget = api.focusTarget || firstControl(body);
    if (focusTarget) {
      focusTarget.focus();
      if (api.focusSelect && focusTarget.select) focusTarget.select();
    }
    return api;
  };

  /**
   * AuroraBox engine. The same dialog markup goes into a <template>; AuroraBox.open('#id')
   * clones it into its inline panel. cloneNode does not copy event listeners, so once the
   * aurorabox:content event says the clone is in, the clone is swapped for the original
   * element (moving a node keeps its listeners). Closing goes through AuroraBox.close();
   * the aurorabox:closed event then runs the same cleanup the native engine does.
   */
  P._openModalInAuroraBox = function (type, opts, builder, dcfg) {
    var self = this;
    var AB = global.AuroraBox;
    var opener = activeOpener(self);
    var saved = this._currentRange();
    var shellId = this.ns + '-abmodal-' + (++seq);
    // AuroraBox hosts this in a native <dialog>, which already gives the modal dialog role and
    // name. A second role="dialog" inside it would nest dialogs and announce the name twice.
    var shell = buildShell(this, type, opts, dcfg, 'div', { id: shellId });
    var dlg = shell.dlg, body = shell.body, foot = shell.foot;
    var entry = { kind: 'box', dlg: dlg, levelDlg: null, close: null, range: saved ? saved.cloneRange() : null, opts: opts, opened: false, done: false, opener: opener };
    var result;
    // AuroraBox writes its deep-link hash for inline panels (its current build does not
    // honour hash: '' for inline opens), so the page's own hash is remembered and restored.
    var preHash = location.hash;

    function cleanup() {
      if (entry.done) return;
      entry.done = true;
      if (entry.fieldObserver) { entry.fieldObserver.disconnect(); entry.fieldObserver = null; }
      if (entry.removeOpened) { entry.removeOpened(); entry.removeOpened = null; }
      document.removeEventListener('aurorabox:content', onContent);
      document.removeEventListener('aurorabox:closed', onOurLevelClosed);
      // Parity with the native engine, where the dialog fires a close event on teardown.
      try { dlg.dispatchEvent(new global.Event('close')); } catch (e) { /* very old engines */ }
      // Restore the page's own URL hash (replaceState does not fire hashchange).
      try {
        if (location.hash !== preHash && /#aurorabox=/.test(location.hash))
          history.replaceState(null, '', location.pathname + location.search + preHash);
      } catch (e) { /* ignore */ }
      if (entry.tpl && entry.tpl.parentNode) entry.tpl.parentNode.removeChild(entry.tpl);
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      var i = self._modals.indexOf(entry);
      if (i >= 0) self._modals.splice(i, 1);
      if (self._toastModalHold) self._toastModalHold();
      if (entry.range) self._savedRange = entry.range;
      if (opts && typeof opts.onClose === 'function') opts.onClose.call(self, result);
      restoreFocus(self, entry.opener);
    }
    // AuroraBox v1.2 stacks dialogs — one <dialog> element per stack level — and
    // dispatches aurorabox:closed on the dialog element that closed, AFTER emptying
    // that level's content (so our shell is no longer inside it). A dialog closing
    // in another level (for example AuroraFM's help modal, opened from a stacked
    // manager) must NOT tear this session down; only our own level may.
    function onOurLevelClosed(e) {
      var t = e && e.target;
      if (t && t.nodeType === 1) {          // the closing <dialog>
        if (t !== entry.levelDlg) return;   // another AuroraBox level closed
      } else if (AB.isOpen && AB.isOpen()) {
        return;                             // not attributed to a dialog, session still open
      }
      cleanup();
    }
    function onContent() {
      var clone = document.getElementById(shellId);
      if (!clone || clone === dlg || !clone.parentNode) return;
      // Swap AuroraBox's listener-less clone for the original element.
      clone.parentNode.replaceChild(dlg, clone);
      entry.opened = true;
      // Remember the AuroraBox stack level that hosts this dialog, so the
      // aurorabox:closed handler can tell our level's close from another's.
      entry.levelDlg = dlg.closest('dialog');
      // AuroraBox focuses the dialog's first button (the header Close button) after it opens.
      // Move focus to the requested or first visible body control once that has happened.
      var onOpened = function () {
        document.removeEventListener('aurorabox:opened', onOpened);
        entry.removeOpened = null;
        if (!entry.opened || entry.done) return;
        var active = document.activeElement;
        if (!api.focusTarget && active && body.contains(active)) return;
        var focusTarget = api.focusTarget || firstControl(body);
        if (focusTarget) {
          focusTarget.focus();
          if (api.focusSelect && focusTarget.select) focusTarget.select();
        }
      };
      entry.removeOpened = function () { document.removeEventListener('aurorabox:opened', onOpened); };
      document.addEventListener('aurorabox:opened', onOpened);
    }
    entry.close = function () {
      if (entry.done) return;
      if (entry.opened) { AB.close(); return; }   // cleanup runs on aurorabox:closed
      cleanup();
    };

    var api = {
      dialog: dlg, body: body, foot: foot, editor: self, opts: opts,
      focusTarget: null, focusSelect: false,
      close: entry.close,
      setResult: function (v) { result = v; }
    };
    shell.close.addEventListener('click', api.close);

    builder.call(self, api, opts);
    entry.fieldObserver = markDialogFields(body);
    var tpl = make('template', { id: shellId + '-tpl' });
    tpl.content.appendChild(dlg);
    document.body.appendChild(tpl);
    entry.tpl = tpl;
    this._modals.push(entry);
    if (this._toastModalHold) this._toastModalHold();
    document.addEventListener('aurorabox:content', onContent);
    document.addEventListener('aurorabox:closed', onOurLevelClosed);
    try {
      // hash: '' keeps AuroraBox from writing its own #aurorabox= deep link.
      AB.open('#' + tpl.id, { theme: this.themeName ? this.themeName() : (this.options.theme === 'dark' ? 'dark' : 'light'), hash: '' });
    } catch (e) {
      cleanup();
      throw e;
    }
    // Safety net: if AuroraBox never reports injected content, undo the open.
    setTimeout(function () { if (!entry.opened) cleanup(); }, 600);
    return api;
  };

  P.registerModal = function (type, builder) {
    this._modalBuilders = this._modalBuilders || Object.create(null);
    this._modalBuilders[type] = builder;
  };

  /** Dialog transitions, selectable with options.dialog.openTransition / closeTransition. */
  var DIALOG_TRANSITIONS = ['fade-zoom', 'fade', 'zoom', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'flip', 'drop', 'none'];
  P.dialogTransitions = function () { return DIALOG_TRANSITIONS.slice(); };

  /** Reduced motion: skip the animation and close straight away. */
  function prefersNoMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /**
   * Closes a dialog with its exit animation. The dialog is closed (and removed) once the
   * animation ends, or after a short fallback timer if the animation never fires.
   */
  P._closeModal = function (dlg) {
    if (!dlg || dlg._closing) return;
    if (!dlg.open) { this._removeModal(dlg); return; }
    dlg._closing = true;
    var self = this;
    var finish = function () {
      if (dlg._finished) return;
      dlg._finished = true;
      if (dlg.open) dlg.close();
      self._removeModal(dlg);
    };
    if (prefersNoMotion()) { finish(); return; }
    dlg.classList.add('aurora-closing');
    var box = dlg.querySelector('.aurora-dialog-box');
    if (box) box.addEventListener('animationend', function (e) { if (e.target === box) finish(); });
    var ms = parseFloat(dlg.style.getPropertyValue('--aurora-dlg-duration')) || 180;
    setTimeout(finish, ms + 80);
  };

  P._removeModal = function (dlg) {
    if (dlg) dlg._finished = true;
    var idx = -1;
    var opener = null;
    var removed = false;
    for (var i = 0; i < this._modals.length; i++) if (this._modals[i].dlg === dlg) idx = i;
    if (idx >= 0) {
      var entry = this._modals.splice(idx, 1)[0];
      removed = true;
      opener = entry.opener;
      if (this._toastModalHold) this._toastModalHold();
      if (entry.fieldObserver) { entry.fieldObserver.disconnect(); entry.fieldObserver = null; }
      if (entry.range) this._savedRange = entry.range;
      if (entry.opts && typeof entry.opts.onClose === 'function') entry.opts.onClose.call(this, dlg._result);
    }
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    // dlg.close() can fire the native close event after _removeModal has already torn this
    // dialog down; only the call that owned the entry may move focus.
    if (removed) restoreFocus(this, opener);
  };

  P.closeModals = function () {
    this._modals.slice().forEach(function (m) { m.close(); });
  };

  /**
   * Changes the formStyles option and restyles the dialogs already open, so a CMS that learns its
   * form CSS late (or toggles it) does not have to close and reopen. Returns the editor.
   */
  P.setDialogFormStyles = function (mode) {
    this.options.dialog = Object.assign({}, this.options.dialog, { formStyles: mode });
    var on = mode === 'editor';
    for (var i = 0; i < this._modals.length; i++) {
      var dlg = this._modals[i].dlg;
      if (dlg && dlg.classList) dlg.classList.toggle('aurora-form-styles-editor', on);
    }
    return this;
  };

  /* ---------- small form helpers ---------- */

  // Every input, select and textarea inside a field carries `aurora-field-input`: a stable hook a
  // host can style without a bare element selector, and the marker the field tests look for.
  function markFieldControls(control) {
    if (!control || control.nodeType !== 1) return;
    var all = /^(INPUT|SELECT|TEXTAREA)$/.test(control.nodeName)
      ? [control]
      : (control.querySelectorAll ? control.querySelectorAll('input, select, textarea') : []);
    for (var i = 0; i < all.length; i++) if (all[i].classList) all[i].classList.add('aurora-field-input');
  }
  // A field's label points at its control: the control takes an id when it has none, so the
  // association is real and not only visual.
  var fieldSeq = 0;
  function field(label, control) {
    markFieldControls(control);
    var formControl = control && /^(INPUT|SELECT|TEXTAREA)$/.test(control.nodeName);
    if (formControl && !control.id) control.id = 'aurora-fld-' + (++fieldSeq);
    var labelAttrs = formControl ? { for: control.id, text: label } : { text: label };
    return make('div', { class: 'aurora-field' }, [make('label', labelAttrs), control]);
  }
  function input(type, value, attrs) {
    return make('input', Object.assign({ type: type, value: value == null ? '' : value }, attrs || {}));
  }
  function checkbox(label, checked) {
    var c = make('input', { type: 'checkbox' });
    c.checked = !!checked;
    return { el: make('label', { class: 'aurora-field-check' }, [c, label]), input: c };
  }
  function footButtons(api, primaryText, onPrimary) {
    var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: api.editor.t('cancel') });
    cancel.addEventListener('click', api.close);
    var ok = make('button', { type: 'button', class: 'aurora-primary', text: primaryText });
    ok.addEventListener('click', onPrimary);
    api.foot.appendChild(cancel);
    api.foot.appendChild(ok);
    return ok;
  }
  function escape(value) {
    return AuroraDocs.escapeText(value == null ? '' : value).replace(/'/g, '&#39;');
  }
  function option(value, text) {
    return make('option', { value: value, text: text });
  }
  function select(options, attrs, value) {
    var el = make('select', attrs || {}, (options || []).map(function (pair) { return option(pair[0], pair[1]); }));
    if (value !== undefined && value !== null) el.value = value;
    return el;
  }
  function button(kind, text) {
    return make('button', { type: 'button', class: kind === 'primary' ? 'aurora-primary' : 'aurora-secondary', text: text });
  }
  function clean(value, limit) {
    var out = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return limit ? out.slice(0, limit) : out;
  }
  function hint(text) {
    return make('p', { class: 'aurora-field-hint', text: text == null ? '' : text });
  }
  function focus(control, select) {
    setTimeout(function () {
      if (!control) return;
      control.focus();
      if (select && control.select) control.select();
    }, 0);
  }
  /** Focusable controls inside a dialog shell, in tab order, skipping hidden or disabled ones. */
  function dialogStops(container) {
    if (!container) return [];
    var list = container.querySelectorAll('button, input, select, textarea, a[href], [tabindex]');
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.disabled || el.hidden || el.tabIndex < 0) continue;
      if (el.type === 'hidden') continue;
      if (el.closest && el.closest('[hidden], [aria-hidden="true"]')) continue;
      if (!el.getClientRects().length) continue;
      out.push(el);
    }
    return out;
  }
  /** Keeps Tab and Shift+Tab inside the dialog shell instead of dropping focus on the page body. */
  function trapDialogTab(container, e) {
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (!container.contains(e.target)) return;
    var stops = dialogStops(container);
    if (!stops.length) return;
    var first = stops[0], last = stops[stops.length - 1];
    if (e.shiftKey) {
      if (e.target === first) {
        e.preventDefault(); e.stopPropagation(); last.focus();
      }
    } else if (e.target === last) {
      e.preventDefault(); e.stopPropagation(); first.focus();
    }
  }
  /** The first body control a keyboard user can see and reach, skipping hidden or disabled ones. */
  function firstControl(body) {
    if (!body) return null;
    var list = body.querySelectorAll('input,select,textarea,button');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.disabled || el.hidden || el.tabIndex < 0) continue;
      if (el.type === 'hidden') continue;
      if (el.closest && el.closest('[hidden]')) continue;
      if (!el.getClientRects().length) continue;
      return el;
    }
    return null;
  }
  function text(value) { return value == null ? '' : String(value); }
  function trim(value) { return text(value).trim(); }
  function lines(value) { return text(value).replace(/\r\n?/g, '\n').split('\n'); }
  function at(editable, selector, node) {
    var el = node && node.nodeType === 3 ? node.parentNode : node;
    if (!el || !el.closest) return null;
    var found = el.closest(selector);
    return found && editable && editable.contains(found) ? found : null;
  }
  function atCaret(editor, selector) {
    var range = editor && editor._currentRange ? editor._currentRange() : null;
    if (!range) return null;
    var found = at(editor.editable, selector, range.startContainer) || at(editor.editable, selector, range.endContainer);
    if (found) return found;
    if (range.collapsed) return null;
    var common = range.commonAncestorContainer;
    if (common && common.nodeType === 3) common = common.parentNode;
    var inside = common && common.nodeType === 1 && common.querySelector ? common.querySelector(selector) : null;
    return inside && editor.editable.contains(inside) ? inside : null;
  }
  function dblclick(editor, selector, onPick) {
    function handler(event) {
      var target = at(editor.editable, selector, event.target);
      if (!target) return;
      event.preventDefault();
      onPick(target);
    }
    function remove() { editor.editable.removeEventListener('dblclick', handler); }
    editor.editable.addEventListener('dblclick', handler);
    editor.on('destroy', remove);
  }
  function fail(editor, message) {
    editor.notify(message, 'error');
    return false;
  }
  /** Reads a chosen file as text with FileReader; rejects when the file cannot be read. */
  function readTextFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('The file could not be read')); };
      reader.readAsText(file);
    });
  }

  /**
   * The plugin kit. A plugin dialog needs the same few pieces as a built-in one, and copying them
   * into every plugin made the same markup and the same escaping run through many files. They live
   * here once, beside the dialogs that use them:
   *
   *   AuroraDocs.dialog.escape(v)                  v escaped for text or a quoted attribute
   *   AuroraDocs.dialog.field(label, control)      a labelled field, the control marked and named
   *   AuroraDocs.dialog.input(type, value, attrs)  an input with a value and extra attributes
   *   AuroraDocs.dialog.checkbox(label, checked)   { el, input } for a labelled checkbox
   *   AuroraDocs.dialog.option(value, text)        one <option>
   *   AuroraDocs.dialog.select(options, attrs, v)  a select from [value, text] pairs, set to v
   *   AuroraDocs.dialog.button(kind, text)         a primary or secondary button
   *   AuroraDocs.dialog.foot(api, text, run)       the cancel button and the primary button
   *   AuroraDocs.dialog.clean(value, limit?)       collapsed, trimmed text, optionally cut short
   *   AuroraDocs.dialog.text(value)                value as a string, empty for null or undefined
   *   AuroraDocs.dialog.trim(value)                trimmed text
   *   AuroraDocs.dialog.lines(value)               normalized lines; CRLF and CR become LF
   *   AuroraDocs.dialog.at(editable, sel, node)    closest matching element inside editable
   *   AuroraDocs.dialog.atCaret(editor, sel)       matching element at the caret or in the selection
   *   AuroraDocs.dialog.dblclick(editor, sel, fn)  opens fn(target) on a double-click of sel
   *   AuroraDocs.dialog.fail(editor, message)      shows an error notice and returns false
   *   AuroraDocs.dialog.readTextFile(file)         reads a chosen file as text; Promise<string>
   *   AuroraDocs.dialog.hint(text)                 a field hint paragraph
   *   AuroraDocs.dialog.focus(control, select?)    focuses a control after the dialog opens
   */
  AuroraDocs.dialog = {
    escape: escape,
    field: field,
    input: input,
    checkbox: checkbox,
    option: option,
    select: select,
    button: button,
    foot: footButtons,
    clean: clean,
    text: text,
    trim: trim,
    lines: lines,
    at: at,
    atCaret: atCaret,
    dblclick: dblclick,
    fail: fail,
    readTextFile: readTextFile,
    hint: hint,
    focus: focus
  };

  /* ---------- image modal (figure + figcaption) ---------- */

  P._modalBuildersInit = function () {
    var self = this;
    if (this._modalBuilders) return;
    this._modalBuilders = Object.create(null);

    this.registerModal('image', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var target = opts.target && opts.target.nodeName === 'IMG' ? opts.target : null;
      var fig = target && target.closest ? target.closest('figure') : null;
      // The caption that belongs to this picture, not simply the first caption in the figure.
      var cap = fig ? ed._figureCaptionOf(fig, target) : null;
      function pxSize(v) { var m = /^([\d.]+)px$/i.exec(String(v || '').trim()); return m ? m[1] : ''; }
      var src = input('text', target ? target.getAttribute('src') : '', { placeholder: 'https://… or data:image/…', 'aria-label': t('src') });
      var alt = input('text', target ? target.getAttribute('alt') : '', { 'aria-label': t('alt') });
      var title = input('text', target ? target.getAttribute('title') : '', { 'aria-label': t('title') });
      // The resizer keeps sizes in inline styles, so seed from those when the attributes are absent.
      var w = input('number', target ? (target.getAttribute('width') || pxSize(target.style.width)) : '', { min: '0', 'aria-label': t('width') });
      var h = input('number', target ? (target.getAttribute('height') || pxSize(target.style.height)) : '', { min: '0', 'aria-label': t('height') });
      var align = make('select', { 'aria-label': t('align') }, [
        make('option', { value: '', text: t('none') }),
        make('option', { value: 'left', text: t('left') }),
        make('option', { value: 'center', text: t('center') }),
        make('option', { value: 'right', text: t('right') })
      ]);
      align.value = target ? (target.style.float || target.getAttribute('data-align') || '') : '';
      var caption = input('text', cap ? cap.textContent : '', { 'aria-label': t('caption') });
      // A new picture is only wrapped when it has a caption; an existing figure always stays.
      var figureChk = checkbox(t('figure'), !!fig);
      var keepFig = figureChk.input;
      var decorative = checkbox(t('decorative'), !!target && target.getAttribute('data-decorative') === 'true');
      var dec = decorative.input;
      function syncCaption() {
        caption.disabled = !keepFig.checked;
        if (!keepFig.checked) caption.value = '';
      }
      keepFig.addEventListener('change', syncCaption);
      syncCaption();
      dec.addEventListener('change', function () {
        alt.disabled = dec.checked;
        if (dec.checked) alt.value = '';
      });
      alt.disabled = dec.checked;
      var upBtn = ed.fileUploadButton('image', function (url) { src.value = url; });
      var filesBtn = make('button', { type: 'button', text: t('files') });
      filesBtn.addEventListener('click', function () { ed.openFileManager({ mode: 'image', onPick: function (url) { src.value = url; } }); });

      api.body.appendChild(field(t('src'), make('div', { class: 'aurora-field-row' }, [src, upBtn, filesBtn])));
      api.body.appendChild(field(t('alt'), alt));
      api.body.appendChild(field(t('title'), title));
      // Lock aspect ratio: while on, changing one size sets the other to keep the picture's ratio.
      // The ratio is the picture's own shape, read from the preview once it has loaded.
      var lock = checkbox(t('lockRatio'), true);
      var ratio = 0;   // width / height of the picture; 0 until it is known
      function follow(from) {
        if (!lock.input.checked || !ratio) return;
        if (from === 'w' && w.value) h.value = String(Math.round(Number(w.value) / ratio));
        if (from === 'h' && h.value) w.value = String(Math.round(Number(h.value) * ratio));
      }
      w.addEventListener('input', function () { follow('w'); });
      h.addEventListener('input', function () { follow('h'); });
      api.body.appendChild(field(t('width') + ' / ' + t('height'), make('div', { class: 'aurora-field-row' }, [w, h])));
      api.body.appendChild(field('', lock.el));
      api.body.appendChild(field(t('align'), align));
      api.body.appendChild(field(t('figure'), figureChk.el));
      api.body.appendChild(field(t('caption'), caption));
      api.body.appendChild(field('', decorative.el));
      // Responsive sources: a <picture> can hold several <source> elements, and the dialog used to
      // edit only the <img>, leaving them unreachable. Empty rows are ignored on save.
      var sourceList = make('div', { class: 'aurora-img-sources' });
      var sourceRows = [];
      function addSourceRow(data) {
        var d = data || {};
        var row = make('div', { class: 'aurora-img-source' });
        var url = input('text', d.srcset || '', { placeholder: 'a-2x.jpg 2x', 'aria-label': t('srcset') });
        var media = input('text', d.media || '', { placeholder: '(min-width: 800px)', 'aria-label': t('mediaQuery') });
        var mime = input('text', d.type || '', { placeholder: 'image/webp', 'aria-label': t('mimeType') });
        var del = make('button', { type: 'button', class: 'aurora-img-source-remove', text: '×', 'aria-label': t('removeMedia') });
        var entry = { row: row, srcset: url, media: media, type: mime };
        del.addEventListener('click', function () {
          sourceRows = sourceRows.filter(function (r) { return r !== entry; });
          row.remove();
        });
        row.appendChild(url);
        row.appendChild(media);
        row.appendChild(mime);
        row.appendChild(del);
        sourceList.appendChild(row);
        sourceRows.push(entry);
      }
      if (target && target.closest) {
        var pic = target.closest('picture');
        if (pic) Array.prototype.forEach.call(pic.querySelectorAll('source'), function (s) {
          addSourceRow({ srcset: s.getAttribute('srcset') || '', media: s.getAttribute('media') || '', type: s.getAttribute('type') || '' });
        });
      }
      var addSourceBtn = make('button', { type: 'button', text: t('addSource') });
      addSourceBtn.addEventListener('click', function () { addSourceRow({}); });
      api.body.appendChild(field(t('sources') + ' · ' + t('mediaQuery') + ' · ' + t('mimeType'), make('div', null, [sourceList, addSourceBtn])));

      // Preview
      var preview = make('img', { alt: '', style: { maxWidth: '100%', maxHeight: '160px', display: 'block', margin: '8px auto' } });
      // The picture's own shape sets the ratio the lock keeps. It is read when the preview loads.
      preview.addEventListener('load', function () {
        if (preview.naturalWidth && preview.naturalHeight) ratio = preview.naturalWidth / preview.naturalHeight;
      });
      src.addEventListener('input', function () { preview.src = src.value; });
      preview.src = src.value;
      api.body.appendChild(make('div', { class: 'aurora-field' }, [make('span', { class: 'aurora-label', text: '' }), preview]));

      if (target) {
        var removeBtn = make('button', { type: 'button', class: 'aurora-img-remove', text: t('removeMedia') });
        removeBtn.addEventListener('click', function () {
          api.editor._removeImage(target);
          api.close();
        });
        api.foot.appendChild(removeBtn);
      }
      footButtons(api, target ? t('update') : t('insert'), function () {
        var url = src.value.trim();
        if (!url) { api.editor.notify(t('src') + ' is required', 'error'); return; }
        var sourceData = [], badSource = false;
        sourceRows.forEach(function (row) {
          var s = row.srcset.value.trim();
          if (!s) return;
          if (!AuroraDocs.sanitize('<img src="/x.jpg" srcset="' + escapeAttr(s) + '">', {}).includes('srcset=')) { badSource = true; return; }
          sourceData.push({ srcset: s, media: row.media.value.trim(), type: row.type.value.trim() });
        });
        if (badSource) { api.editor.notify('Unsafe image URL', 'error'); return; }
        // Final URL check: the sanitiser drops the src attribute if the scheme is unsafe.
        if (!AuroraDocs.sanitize('<img src="' + escapeAttr(url) + '">', {}).includes('src="')) {
          api.editor.notify('Unsafe image URL', 'error'); return;
        }
        var img = target || make('img');
        img.setAttribute('src', url);
        if (dec.checked) {
          // A decorative picture needs an empty alt, not a missing one: screen readers then skip it.
          img.setAttribute('alt', '');
          img.setAttribute('data-decorative', 'true');
        } else {
          setOrRemove(img, 'alt', alt.value.trim());
          img.removeAttribute('data-decorative');
        }
        setOrRemove(img, 'title', title.value);
        var wv = String(w.value || '').trim();
        var hv = String(h.value || '').trim();
        setOrRemove(img, 'width', wv);
        setOrRemove(img, 'height', hv);
        // The resizer writes inline styles, which win over the attributes. The dialog is the authority
        // here, so it writes both and clears a stale size rather than leaving the old one in place.
        if (wv) img.style.width = wv + 'px'; else img.style.removeProperty('width');
        if (hv) img.style.height = hv + 'px'; else img.style.removeProperty('height');
        if (align.value) { img.style.float = align.value; img.setAttribute('data-align', align.value); }
        else { img.style.removeProperty('float'); img.removeAttribute('data-align'); }
        if (img.getAttribute('style') === '') img.removeAttribute('style');
        // Apply the source rows: build a picture when there are sources, update it when there is
        // one, and unwrap it when every source was removed.
        var picNow = img.closest ? img.closest('picture') : null;
        if (sourceData.length) {
          if (!picNow) {
            picNow = make('picture');
            if (img.parentNode) img.parentNode.insertBefore(picNow, img);
            picNow.appendChild(img);
          }
          Array.prototype.slice.call(picNow.querySelectorAll('source')).forEach(function (s) { s.remove(); });
          sourceData.forEach(function (s) {
            var so = make('source', { srcset: s.srcset });
            if (s.media) so.setAttribute('media', s.media);
            if (s.type) so.setAttribute('type', s.type);
            picNow.insertBefore(so, img);
          });
        } else if (picNow) {
          picNow.parentNode.insertBefore(img, picNow);
          picNow.remove();
        }
        var text = caption.value.trim();
        if (!target) {
          api.editor._restoreRange();
          api.editor._pushHistory();
          var out = img;
          if (keepFig.checked) {
            out = make('figure');
            out.appendChild(img);
            if (text) out.appendChild(make('figcaption', { text: text }));
          }
          api.editor.insertNode(out);
        } else {
          // Only this picture's own frame and caption change: siblings in a shared figure stay.
          api.editor._updateImageFigure(img, keepFig.checked, text);
        }
        api.editor.afterEdit();
        api.close();
      });
    });

    this.registerModal('link', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var target = opts.target && opts.target.nodeName === 'A' ? opts.target : null;
      var selText = target ? target.textContent : (ed._currentRange() ? ed._currentRange().toString() : '');
      var text = input('text', selText, { 'aria-label': t('text') });
      var hrefNow = target ? target.getAttribute('href') || '' : '';
      var url = input('url', hrefNow, { 'aria-label': t('url'), placeholder: 'https://' });
      var types = AuroraDocs.LINK_TYPES || ['web', 'email', 'tel', 'sms'];
      var allowed = AuroraDocs.linkTypesFor ? AuroraDocs.linkTypesFor(ed.markup, ed.options.markupLinkTypes) : types;
      var typeNames = { web: 'linkTypeWeb', email: 'linkTypeEmail', tel: 'linkTypePhone', sms: 'linkTypeSms' };
      var typeSel = make('select', { 'aria-label': t('linkType') }, types.map(function (kind) {
        var option = make('option', { value: kind, text: t(typeNames[kind]) });
        if (allowed.indexOf(kind) < 0) option.disabled = true;
        return option;
      }));
      var hintId = 'aurora-link-hint-' + ed.uid;
      var hint = make('p', { class: 'aurora-link-hint', id: hintId, role: 'status' });
      var useHttps = checkbox(t('linkUseHttps'), false);
      useHttps.el.hidden = true;
      var bare = function (kind, value) {
        var v = String(value == null ? '' : value).trim();
        if (kind === 'email') return v.replace(/^mailto:/i, '');
        if (kind === 'tel') return v.replace(/^tel:/i, '');
        if (kind === 'sms') return v.replace(/^sms:/i, '');
        return v;
      };
      var syncPlaceholder = function () {
        var kind = typeSel.value;
        url.setAttribute('placeholder', kind === 'email' ? 'name@example.com'
          : kind === 'tel' || kind === 'sms' ? '+1 555 0100' : 'https://');
      };
      typeSel.value = AuroraDocs.linkTypeOf ? AuroraDocs.linkTypeOf(hrefNow) : 'web';
      if (allowed.indexOf(typeSel.value) < 0) typeSel.value = allowed[0] || 'web';
      url.value = bare(typeSel.value, hrefNow);
      syncPlaceholder();
      var title = input('text', target ? target.getAttribute('title') : '', { 'aria-label': t('title') });
      var targetSel = make('select', { 'aria-label': t('target') }, [
        make('option', { value: '_self', text: t('sameWindow') }),
        make('option', { value: '_blank', text: t('newWindow') })
      ]);
      targetSel.value = target && target.getAttribute('target') === '_blank' ? '_blank' : '_self';
      var saved = (ed.options.links || []);
      var pick = make('select', { 'aria-label': t('chooseLink') }, [make('option', { value: '', text: t('chooseLink') })]);
      // The entry's type, or null when this profile cannot carry it. A saved SMS link is no more
      // usable in an email document than the SMS option is, so neither is offered.
      var savedType = function (l) {
        var kind = AuroraDocs.linkTypeOf ? AuroraDocs.linkTypeOf(l.url) : 'web';
        return allowed.indexOf(kind) < 0 ? null : kind;
      };
      // An entry this profile cannot carry is disabled and grouped under one heading: a greyed row on
      // its own reads as a mistake rather than a rule, and says nothing about why it is missing.
      var blocked = make('optgroup', { label: t('unavailableLinks') });
      saved.forEach(function (l, i) {
        var option = make('option', { value: String(i), text: l.label || l.url });
        if (savedType(l)) pick.appendChild(option);
        else { option.disabled = true; blocked.appendChild(option); }
      });
      if (blocked.children.length) pick.appendChild(blocked);
      // The label the picker itself wrote, so the next pick replaces it while text the writer typed
      // is left alone. The empty value is the placeholder, not saved[0]. Editing a link starts from
      // the anchor's own text, because there the writer is choosing a saved link and its label is
      // the better one; a selection in the document is text they already chose and stays.
      var pickedText = target ? selText : '';
      /** Selects the entry the URL field spells, so the picker shows state and not only the last pick. */
      var syncPick = function () {
        var value = url.value.trim();
        var match = '';
        for (var i = 0; i < saved.length; i++) {
          var kind = savedType(saved[i]);
          if (kind && kind === typeSel.value && bare(kind, saved[i].url) === value) { match = String(i); break; }
        }
        pick.value = match;
      };
      pick.addEventListener('change', function () {
        var index = pick.value === '' ? -1 : Number(pick.value);
        var l = index >= 0 ? saved[index] : null;
        var kind = l ? savedType(l) : null;
        if (!l || !kind) { pick.value = ''; return; }
        typeSel.value = kind;
        url.value = bare(kind, l.url);
        syncPlaceholder();
        if (l.label && (!text.value.trim() || text.value === pickedText)) {
          text.value = l.label;
          pickedText = l.label;
        }
        // An entry may carry the dialog's other fields; one that does not leaves the writer's own
        // value in place, so picking a link never silently clears a title or window target.
        if (l.title) title.value = l.title;
        if (l.target === '_blank' || l.target === '_self') targetSel.value = l.target;
        // A <select> reports no change when the same entry is chosen twice, so the picker goes back
        // to its placeholder: the URL field is the state, the picker is an action.
        pick.value = '';
        updateHint();
        // The pick just changed three fields at once, so it says what it applied: the hint is the
        // dialog's live region and would otherwise stay silent on success.
        if (!hint.textContent) hint.textContent = l.label ? l.label + ' — ' + url.value : url.value;
      });
      typeSel.addEventListener('change', function () {
        url.value = bare(typeSel.value, url.value);
        syncPlaceholder();
        url.focus();
        syncPick();
        updateHint();
      });
      var updateHint = function () {
        var kind = typeSel.value;
        var href = AuroraDocs.normalizeLink ? AuroraDocs.normalizeLink(kind, url.value, ed.markup, ed.options.markupLinkTypes) : null;
        hint.textContent = '';
        hint.className = 'aurora-link-hint';
        url.removeAttribute('aria-invalid');
        useHttps.el.hidden = true;
        useHttps.input.checked = false;
        if (!url.value.trim()) return;
        if (!href) {
          hint.textContent = t('linkInvalid').replace('{type}', t(typeNames[kind] || 'linkTypeWeb'));
          hint.className = 'aurora-link-hint aurora-link-hint-error';
          url.setAttribute('aria-invalid', 'true');
          return;
        }
        if (href !== url.value.trim()) {
          hint.textContent = t('linkNormalised').replace('{href}', href);
        }
        if (kind === 'web' && /^http:\/\//i.test(href)) {
          useHttps.el.hidden = false;
          if (!hint.textContent) hint.textContent = t('linkInsecure');
        }
        var shown = kind === 'web' ? href : bare(kind, href);
        var typed = text.value.trim();
        if (typed && shown && typed !== shown && /^(?:https?:\/\/|www\.|[^\s@]+@[^\s@]+$|\+?[\d().\-\s]{7,}$)/i.test(typed)) {
          hint.textContent = t('linkTextMismatch');
          hint.className = 'aurora-link-hint aurora-link-hint-warn';
        }
      };
      // Typed text is the writer's from then on: a later pick must not overwrite it.
      text.addEventListener('input', function () { pickedText = ''; updateHint(); });
      url.addEventListener('input', function () { syncPick(); updateHint(); });
      useHttps.input.addEventListener('change', function () {
        if (useHttps.input.checked && /^http:\/\//i.test(url.value.trim())) url.value = url.value.trim().replace(/^http:/i, 'https:');
        updateHint();
      });
      // The picker comes first: it is the shortcut that fills the fields below it, and it returns to
      // its placeholder afterwards, so the dialog reads "choose a link, then adjust it".
      if (saved.length) api.body.appendChild(field(t('selectLink'), pick));
      api.body.appendChild(field(t('text'), text));
      api.body.appendChild(field(t('linkType'), typeSel));
      api.body.appendChild(field(t('url'), url));
      api.body.appendChild(hint);
      api.body.appendChild(useHttps.el);
      api.body.appendChild(field(t('title'), title));
      api.body.appendChild(field(t('target'), targetSel));
      updateHint();
      url.setAttribute('aria-describedby', hintId);
      footButtons(api, target ? t('update') : t('insert'), function () {
        var kind = typeSel.value;
        var href = AuroraDocs.normalizeLink ? AuroraDocs.normalizeLink(kind, url.value, ed.markup, ed.options.markupLinkTypes) : null;
        if (!href) {
          var label = t(typeNames[kind] || 'linkTypeWeb');
          api.editor.notify(t('linkInvalid').replace('{type}', label), 'error');
          url.setAttribute('aria-invalid', 'true');
          hint.textContent = t('linkInvalid').replace('{type}', label);
          hint.className = 'aurora-link-hint aurora-link-hint-error';
          url.focus();
          return;
        }
        var a = target || make('a');
        a.setAttribute('href', href);
        if (text.value.trim() && (!target || target.textContent !== text.value)) a.textContent = text.value;
        if (!a.textContent) a.textContent = kind === 'web' ? href : bare(kind, href);
        setOrRemove(a, 'title', title.value);
        if (targetSel.value === '_blank') { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
        else { a.removeAttribute('target'); a.removeAttribute('rel'); }
        if (!target) {
          api.editor._restoreRange();
          api.editor.insertNode(a);
        }
        api.editor.afterEdit();
        api.close();
      });
      // The URL field is where the link dialog starts, not the link-suggest search box or Close button.
      api.focusTarget = url;
      api.focusSelect = true;
    });

    this.registerModal('video', function (api, opts) { buildMediaModal.call(this, api, opts, 'video'); });
    this.registerModal('audio', function (api, opts) { buildMediaModal.call(this, api, opts, 'audio'); });

    if (AuroraDocs.hasTables) this.registerModal('table', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var rows = input('number', 3, { min: '1', max: '50', 'aria-label': t('rows') });
      var cols = input('number', 3, { min: '1', max: '30', 'aria-label': t('cols') });
      var hdr = checkbox(t('header'), true);
      var ftr = checkbox(t('footer'), false);
      var cap = input('text', '', { 'aria-label': t('caption') });
      api.body.appendChild(field(t('rows'), rows));
      api.body.appendChild(field(t('cols'), cols));
      api.body.appendChild(field(t('header'), hdr.el));
      api.body.appendChild(field(t('footer'), ftr.el));
      api.body.appendChild(field(t('caption'), cap));
      footButtons(api, t('insert'), function () {
        api.editor._restoreRange();
        api.editor.insertTable({ rows: +rows.value, cols: +cols.value, header: hdr.input.checked, footer: ftr.input.checked, caption: cap.value.trim() });
        api.close();
      });
    });

    this.registerModal('help', function (api) {
      var ed = this;
      var rows = [];
      var list = ed.getShortcuts();
      list.forEach(function (s) {
        rows.push(make('tr', null, [
          make('td', { text: s.label }),
          make('td', null, [make('kbd', { text: s.keys })])
        ]));
      });
      api.body.appendChild(make('table', { class: 'aurora-help-table' }, [make('tbody', null, rows)]));
      footButtons(api, ed.t('close'), api.close);
    });

    // Readable names for the About list: a plugin's displayName, else its ID split into words.
    function pluginNames(editor) {
      return Object.keys(editor.plugins).map(function (id) {
        var p = editor.plugins[id] || {};
        if (p.displayName) return p.displayName;
        var words = String(id).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim();
        return words.charAt(0).toUpperCase() + words.slice(1);
      }).join(', ');
    }
    this.registerModal('about', function (api) {
      var ed = this;
      var status = ed.pluginStatus ? ed.pluginStatus() : { skipped: {} };
      var skipped = Object.keys(status.skipped || {});
      var body = make('div', null, [
        make('p', { text: 'AuroraDocs ' + AuroraDocs.VERSION }),
        make('p', { text: ed.t('version') + ': ' + AuroraDocs.VERSION + ' · ' + ed.t('plugins') + ': ' + pluginNames(ed) }),
        skipped.length ? make('p', { class: 'aurora-plugin-skipped', text: ed.t('pluginsSkipped') + ': ' + skipped.map(function (name) { return name + ' (' + (status.skipped[name] || []).join(', ') + ')'; }).join(', ') }) : null,
        make('p', { text: 'Plain JavaScript · no document.execCommand()' })
      ]);
      api.body.appendChild(body);
      footButtons(api, ed.t('close'), api.close);
    });

    // The editor's own confirmation for a lossy markup switch, so the ask is themed, translated and
    // async-capable instead of a native window.confirm(). `requestMarkup()` waits for onClose.
    this.registerModal('markupconfirm', function (api, opts) {
      var ed = this;
      api.body.appendChild(make('p', { text: (opts && opts.message) || ed.t('markupConfirm') }));
      function answer(value) { api.setResult(value); api.close(); }
      var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: ed.t('cancel') });
      cancel.addEventListener('click', function () { answer(false); });
      var ok = make('button', { type: 'button', class: 'aurora-primary', text: ed.t('markupContinue') });
      ok.addEventListener('click', function () { answer(true); });
      api.foot.appendChild(cancel);
      api.foot.appendChild(ok);
      ok.focus();
    });

    // A writer-facing view of the document contract: why a link cannot be inserted, why a plugin
    // is off, and which save-metadata version the reference endpoints will write.
    this.registerModal('profile', function (api) {
      var ed = this;
      var info = ed.profileInfo ? ed.profileInfo() : { markup: ed.markup, linkTypes: [], activePlugins: [], skippedPlugins: {}, metadataVersion: 1 };
      var labels = {
        html: ed.t('profileHtml'), email: ed.t('profileEmail'), plain: ed.t('profilePlain')
      };
      function row(label, value) {
        return make('div', { class: 'aurora-profile-row' }, [
          make('span', { class: 'aurora-profile-key', text: label }),
          make('span', { class: 'aurora-profile-value', text: value })
        ]);
      }
      var skipped = Object.keys(info.skippedPlugins);
      var body = make('div', { class: 'aurora-profile-dialog' }, [
        row(ed.t('profileCurrent'), labels[info.markup] || info.markup),
        row(ed.t('profileLinks'), info.linkTypes.length ? info.linkTypes.join(', ') : ed.t('profileNone')),
        row(ed.t('profilePlugins'), info.activePlugins.length ? info.activePlugins.join(', ') : ed.t('profileNone')),
        skipped.length ? row(ed.t('profileSkipped'), skipped.map(function (name) {
          return name + ' (' + (info.skippedPlugins[name] || []).join(', ') + ')';
        }).join(', ')) : null,
        row(ed.t('profileMetadata'), String(info.metadataVersion)),
        make('p', { class: 'aurora-hint', text: ed.t('profileHint') })
      ]);
      api.body.appendChild(body);
      footButtons(api, ed.t('close'), api.close);
    });

    this.registerModal('filemanager', function (api, opts) {
      // AuroraFM (vendor/fm.min.js) is mounted into the dialog body. Used by
      // openFileManager when the dialog must stack above an AuroraBox session.
      // It mounts in AuroraFM's modal mode (_modal), the same build AuroraFM.open()
      // uses, so the manager brings its full styling: tab header, close button and
      // its own Insert control. The editor shell stays invisible around it.
      var ed = this;
      var host = make('div', { class: 'aurora-fm-host' });
      api.body.appendChild(host);
      // The manager's completion: Insert resolves with the selection (one asset
      // object in single-pick mode, an array in multiple mode), the close button
      // resolves with null. Both close this dialog.
      var fmOpts = Object.assign({}, opts.fmOptions || {}, {
        _modal: true,
        onSelect: function (value) {
          var assets = Array.isArray(value) ? value : (value && typeof value === 'object' ? [value] : []);
          api.setResult(assets);
          api.close();
        }
      });
      var fm = global.AuroraFM.mount(host, fmOpts);
      // The manager carries its own head and foot; drop the editor's chrome and
      // name the dialog for screen readers directly. (api has no head handle, so
      // the head is found in the dialog.)
      var shellHead = api.dialog.querySelector('.aurora-dialog-head');
      if (shellHead && shellHead.parentNode) shellHead.parentNode.removeChild(shellHead);
      if (api.foot && api.foot.parentNode) api.foot.parentNode.removeChild(api.foot);
      api.dialog.removeAttribute('aria-labelledby');
      api.dialog.setAttribute('aria-label', this.t('fileManager'));
      // When the dialog is removed, tear the manager down and then run the caller's handler.
      var prevOnClose = opts.onClose;
      opts.onClose = function (result) {
        fm.destroy();
        if (typeof prevOnClose === 'function') prevOnClose.call(this, result);
      };
    });
  };

  function setOrRemove(el, name, value) {
    if (value === '' || value === null || value === undefined) el.removeAttribute(name);
    else el.setAttribute(name, value);
  }

  function escapeAttr(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function buildMediaModal(api, opts, kind) {
    var ed = this, t = function (k) { return ed.t(k); };
    var target = opts.target && opts.target.nodeName === (kind === 'video' ? 'VIDEO' : 'AUDIO') ? opts.target : null;
    var src = input('text', target ? target.getAttribute('src') : '', { 'aria-label': t('src') });
    var poster = input('text', target ? target.getAttribute('poster') : '', { 'aria-label': t('poster') });
    var w = input('number', target ? (target.getAttribute('width') || '') : '', { min: '0', 'aria-label': t('width') });
    var h = input('number', target ? (target.getAttribute('height') || '') : '', { min: '0', 'aria-label': t('height') });
    var controls = checkbox(t('controls'), target ? target.hasAttribute('controls') : true);
    var autoplay = checkbox(t('autoplay'), target && target.hasAttribute('autoplay'));
    var loop = checkbox(t('loop'), target && target.hasAttribute('loop'));
    var muted = checkbox(t('muted'), target && target.hasAttribute('muted'));
    var preload = make('select', { 'aria-label': t('preload') }, ['none', 'metadata', 'auto'].map(function (v) {
      // The value is the HTML attribute; the label is the text the user reads.
      var labels = { none: t('preloadNone'), metadata: t('preloadMetadata'), auto: t('preloadAuto') };
      return make('option', { value: v, text: labels[v] });
    }));
    preload.value = target ? (target.getAttribute('preload') || 'metadata') : 'metadata';
    var upBtn = ed.fileUploadButton(kind, function (url) { src.value = url; });
    var filesBtn = make('button', { type: 'button', text: t('files') });
    filesBtn.addEventListener('click', function () {
      ed.openFileManager({ mode: kind, onPick: function (url) { src.value = url; } });
    });
    api.body.appendChild(field(t('src'), make('div', { class: 'aurora-field-row' }, [src, upBtn, filesBtn])));
    if (kind === 'video') {
      api.body.appendChild(field(t('poster'), poster));
      api.body.appendChild(field(t('width') + ' / ' + t('height'), make('div', { class: 'aurora-field-row' }, [w, h])));
    }
    api.body.appendChild(field(t('preload'), preload));
    var flags = make('div', { class: 'aurora-field' }, [make('span', { class: 'aurora-label', text: '' }), make('div', null, [
      controls.el, autoplay.el, loop.el, muted.el
    ])]);
    api.body.appendChild(flags);

    footButtons(api, target ? t('update') : t('insert'), function () {
      var url = src.value.trim();
      if (!url) { ed.notify(t('src') + ' is required', 'error'); return; }
      var el = target || make(kind);
      el.setAttribute('src', url);
      setOrRemove(el, 'poster', kind === 'video' ? poster.value.trim() : '');
      if (kind === 'video') { setOrRemove(el, 'width', w.value); setOrRemove(el, 'height', h.value); }
      el.setAttribute('preload', preload.value);
      if (controls.input.checked) el.setAttribute('controls', ''); else el.removeAttribute('controls');
      if (autoplay.input.checked) el.setAttribute('autoplay', ''); else el.removeAttribute('autoplay');
      if (loop.input.checked) el.setAttribute('loop', ''); else el.removeAttribute('loop');
      if (muted.input.checked) el.setAttribute('muted', ''); else el.removeAttribute('muted');
      if (!target) {
        ed._restoreRange();
        ed.insertNode(el);
      }
      ed.afterEdit();
      api.close();
    });
  }

  /* ---------- keyboard shortcut list for the help modal ---------- */

  P.getShortcuts = function () {
    var self = this;
    var out = [];
    this.commands.forEach(function (cmd) {
      if (self.features[cmd.name] === false) return;
      var sc = self._shortcutFor(cmd);
      if (!sc) return;
      out.push({ name: cmd.name, label: self.t(cmd.label || cmd.name), keys: self._shortcutLabel(sc) });
    });
    // The text menu bar has keys of its own. They are listed only when the bar is shown, and they
    // work only while a menu button has focus, so they never clash with the editor shortcuts above.
    if (this.options.toolbarStyle === 'text') {
      out.push({ name: 'menuBarOpen', label: this.t('menuBarOpen'), keys: this._keyLabel('Enter / Space / ↓') });
      out.push({ name: 'menuBarMove', label: this.t('menuBarMove'), keys: this._keyLabel('← / →') });
      out.push({ name: 'menuBarLetter', label: this.t('menuBarLetter'), keys: this._keyLabel('Underlined letter') });
    }
    return out;
  };

  // A key label for a row that is not a command shortcut, formatted like the others.
  P._keyLabel = function (text) { return text; };

  /* ---------- file manager bridge (AuroraFM) ---------- */

  /**
   * Maps the editor's fileManager options and a mode to AuroraFM mount options.
   * cfg.options passes anything straight through to AuroraFM (see its typings).
   */
  function buildFmOptions(self, cfg, opts) {
    var fmOpts = Object.assign({}, cfg.options || {});
    if (cfg.url) fmOpts.endpoint = cfg.url;
    if (cfg.token) fmOpts.token = cfg.token;
    var mode = opts.mode || 'any';
    if (!fmOpts.accept) {
      if (mode === 'image') fmOpts.accept = 'image/*';
      else if (mode === 'video') fmOpts.accept = 'video/*';
      else if (mode === 'audio') fmOpts.accept = 'audio/*';
    }
    // No tabs override: AuroraFM decides which provider tabs to show from the
    // backend's config and the accept filter, so pages keep the tabs their
    // backend actually offers (e.g. the keyless Commons tab).
    if (!fmOpts.theme) fmOpts.theme = (self.themeName ? self.themeName() : (self.options.theme === 'dark' ? 'dark' : 'light')) === 'dark' ? 'dark' : 'light';
    if (!fmOpts.lang && self.options.lang) fmOpts.lang = self.options.lang;
    return fmOpts;
  }

  /**
   * Opens the file manager (AuroraFM). Normal flow: AuroraFM.open(), its own modal
   * picker (AuroraBox when that is loaded, otherwise a native fm-dialog), resolving
   * with the selected assets. When an editor dialog is already open in the AuroraBox
   * engine, AuroraBox cannot host a second dialog, so the manager is mounted into a
   * native <dialog> stacked above the AuroraBox session instead.
   *
   * opts: { mode: 'any'|'image'|'video'|'audio', onPick(url, asset), onCancel() }.
   * onPick is called once per selected asset with its full-size URL; the second
   * argument is the AuroraFM asset object ({src, alt, title, filename, …}).
   */
  P.openFileManager = function (opts) {
    opts = opts || {};
    var self = this;
    var cfg = this.options.fileManager || {};
    if (!(global.AuroraFM && typeof global.AuroraFM.open === 'function')) {
      this.notify('The file manager (AuroraFM) is not loaded. Add vendor/fm.min.js to the page.', 'error');
      return;
    }
    var fmOpts = buildFmOptions(this, cfg, opts);
    function emit(value) {
      // open() resolves with one asset object in single-pick mode and an array in
      // multiple mode (the typings only mention the array); normalise to an array.
      var assets = Array.isArray(value) ? value : (value && typeof value === 'object' ? [value] : []);
      if (assets.length && typeof opts.onPick === 'function') {
        assets.forEach(function (a) {
          opts.onPick.call(self, (a && (a.src || a.url)) || '', a);
        });
      } else if (typeof opts.onCancel === 'function') {
        opts.onCancel.call(self);
      }
    }
    var overBox = !!(global.AuroraBox && this._modals.some(function (m) { return m.kind === 'box'; }));
    if (overBox) {
      this.openModal('filemanager', {
        title: 'fileManager',
        dialog: { engine: 'native' },
        fmOptions: fmOpts,
        onClose: function (sel) { emit(sel); }
      });
    } else {
      global.AuroraFM.open(fmOpts).then(emit, function () { emit(null); });
    }
  };

  /**
   * A plain "Upload" button: a native file input that posts the file to the AuroraFM
   * server backend (fm.php's upload action) and passes the stored file's URL to onDone.
   * Nothing is opened in a dialog.
   */
  P.fileUploadButton = function (mode, onDone) {
    var self = this;
    var cfg = this.options.fileManager || {};
    var endpoint = cfg.url || 'fm.php';
    var sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
    var input = make('input', { type: 'file', class: 'aurora-hidden-file', accept: mode === 'any' ? '' : mode + '/*', 'aria-label': this.t('upload') });
    var btn = make('button', { type: 'button', text: this.t('upload') });
    btn.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var fd = new FormData();
      // Field names follow AuroraFM's server contract (fm.php): file, name, dir.
      fd.append('file', f);
      fd.append('name', f.name);
      fd.append('dir', '');
      // fm.php checks the CSRF token as a token field on the POST body.
      if (cfg.token) fd.append('token', cfg.token);
      btn.disabled = true;
      self.notify(self.t('uploading') || 'Uploading…');
      // fm.php refuses writes without its CSRF token. When the page does not supply
      // one, read it from the backend's config action (same origin, session cookie)
      // and cache it per endpoint for the next uploads.
      var ready = cfg.token ? Promise.resolve() : fmConfigToken(endpoint).then(function (token) { if (token) fd.append('token', token); });
      ready.then(function () {
        return AuroraDocs.request(endpoint + sep + 'action=upload', {
          method: 'POST', body: fd, credentials: 'same-origin', ok: false
        }).then(function (r) { return AuroraDocs.readResponse(r, { as: 'text', maxBytes: 512 * 1024 }).then(function (t) {
            if (t === null) throw new Error('Upload failed: the reply is too large');
            var j; try { j = JSON.parse(t); } catch (e) { throw new Error('Upload failed: server did not return JSON (is the fm.php backend running?)'); }
            if (!j.ok) throw new Error(j.error || 'Upload failed');
            return j;
          }); });
      })
        .then(function (j) {
          var a = j.result || {};
          var name = a.title || a.filename || f.name;
          var url = a.src || a.url;
          if (!url) throw new Error('Upload response had no file URL');
          self.notify((self.t('uploaded') || 'Uploaded') + ': ' + name + ' → ' + url);
          if (typeof onDone === 'function') onDone(url, a);
        })
        .catch(function (e) { self.notify(e.message, 'error'); })
        .then(function () { btn.disabled = false; input.value = ''; });
    });
    var wrap = make('span', null, [btn, input]);
    return wrap;
  };

  // The CSRF token of an fm.php endpoint, read from its config action and cached
  // for the browser session. Resolves '' when the backend does not answer.
  var fmTokenCache = {};
  function fmConfigToken(endpoint) {
    if (!fmTokenCache[endpoint]) {
      var sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
      fmTokenCache[endpoint] = AuroraDocs.request(endpoint + sep + 'action=config', {
        credentials: 'same-origin', headers: { 'Accept': 'application/json' }, ok: false
      })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 128 * 1024 });
        })
        .then(function (j) { return (j && j.ok && j.csrf) ? j.csrf : ''; })
        .catch(function () { return ''; });
    }
    return fmTokenCache[endpoint];
  }

  P.getModalBuilder = function (type) { return this._modalBuilders && this._modalBuilders[type]; };
})(window.AuroraDocs);


/* ===== aurora-commands.js ===== */
/* AuroraDocs — built-in commands (toolbar buttons + shortcut keys).
 * Each command: {name, group, label, type, shortcut, run, active, enabled, popover, handlesCode}
 * Feature toggles: options.features = {bold:false, table:false, ...}
 * Shortcuts can be changed: options.shortcuts.keys = {bold: 'Mod+Alt+B'}
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  var FONT_SIZE_PX = null;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localDateValue(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function localTimeValue(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function formRow(ed, labelKey, control) {
    var row = AuroraDocs.make('label', { class: 'aurora-command-row' });
    row.appendChild(AuroraDocs.make('span', { text: ed.t(labelKey) }));
    row.appendChild(control);
    return row;
  }
  function popoverButton(ed, labelKey, onClick) {
    var b = AuroraDocs.make('button', { type: 'button', text: ed.t(labelKey) });
    b.addEventListener('click', onClick);
    return b;
  }

  P._registerCoreCommands = function () {
    var self = this;
    var cmds = [
      { name: 'undo', group: 'history', shortcut: 'Mod+z', run: function (ed) { ed.undo(); }, codeFallback: null },
      { name: 'redo', group: 'history', shortcut: 'Mod+Shift+z', run: function (ed) { ed.redo(); } },

      { name: 'blockType', group: 'text', type: 'block', label: 'blockType', text: 'paragraph',
        popover: function (ed) {
          var names = { p: 'paragraph', h1: 'heading1', h2: 'heading2', h3: 'heading3', blockquote: 'quote', pre: 'preformatted' };
          return ed._listPopover((ed.options.blockTypes || ['p']).map(function (b) {
            return { label: ed.t(names[b] || b), value: b, checked: ed.getBlockType() === b, style: b === 'p' ? null : null };
          }), function (v) { ed.setBlockType(v); });
        },
        active: function (ed) { return ed.getBlockType() !== 'p'; } },

      { name: 'font', group: 'font', type: 'font', label: 'font', text: 'noFont',
        popover: function (ed) {
          var cur = ed.getFontAtCaret();
          return ed._listPopover((ed.options.fonts || []).map(function (f) {
            return { label: f.name, value: f.family, checked: ed._fontNameFor(cur.family) === f.name, style: { fontFamily: f.family } };
          }), function (v) { ed.applyInlineStyle('font-family', v); });
        } },

      { name: 'fontSize', group: 'font', type: 'font', label: 'fontSize', text: '16px', panelRole: 'group',
        popover: function (ed) {
          var sizes = ed.options.fontSizes || [];
          var units = ed.options.fontUnits || ['px'];
          var curSize = ed.getFontAtCaret().size || '';
          var values = sizes.map(function (s) { return s + 'px'; });
          // The current size is marked even when it comes from CSS or a custom value, so the menu
          // shows which size is active instead of an unchecked list.
          if (curSize && values.indexOf(curSize) < 0) {
            values.push(curSize);
            values.sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
          }
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          var list = ed._listPopover(values.map(function (v) {
            return { label: v, value: v, checked: v === curSize };
          }), function (v) { ed.applyInlineStyle('font-size', v); });
          var unitSel = AuroraDocs.make('select', { 'aria-label': ed.t('fontUnit') }, units.map(function (u) {
            return AuroraDocs.make('option', { value: u, text: u });
          }));
          var custom = AuroraDocs.make('input', { type: 'number', min: '1', step: '1', value: String(parseFloat(curSize) || 16), 'aria-label': ed.t('size'), style: { width: '64px' } });
          var apply = AuroraDocs.make('button', { type: 'button', text: ed.t('applyFont') });
          apply.addEventListener('click', function () {
            ed._closePopover(); ed._restoreRange();
            if (custom.value) ed.applyInlineStyle('font-size', custom.value + unitSel.value);
          });
          wrap.appendChild(list);
          var row = AuroraDocs.make('div', { class: 'aurora-cm-row', style: { padding: '6px 4px', display: 'flex', gap: '4px', alignItems: 'center' } }, [custom, unitSel, apply]);
          wrap.appendChild(row);
          return wrap;
        } },

      { name: 'bold', group: 'inline', shortcut: 'Mod+b', run: function (ed) { ed.toggleInline('bold'); },
        active: function (ed) { return ed.isInlineActive('bold'); } },
      { name: 'italic', group: 'inline', shortcut: 'Mod+i', run: function (ed) { ed.toggleInline('italic'); },
        active: function (ed) { return ed.isInlineActive('italic'); } },
      { name: 'underline', group: 'inline', shortcut: 'Mod+u', run: function (ed) { ed.toggleInline('underline'); },
        active: function (ed) { return ed.isInlineActive('underline'); } },
      { name: 'strike', group: 'inline', shortcut: 'Mod+Shift+x', run: function (ed) { ed.toggleInline('strike'); },
        active: function (ed) { return ed.isInlineActive('strike'); } },
      { name: 'clear', group: 'inline', shortcut: 'Mod+\\', run: function (ed) { ed.clearFormatting(); } },

      { name: 'textCase', group: 'inline', type: 'popover', label: 'textCase', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        popover: function (ed) {
          return ed._listPopover([
            { label: ed.t('textCaseUpper'), value: 'upper' },
            { label: ed.t('textCaseLower'), value: 'lower' },
            { label: ed.t('textCaseTitle'), value: 'title' },
            { label: ed.t('textCaseSentence'), value: 'sentence' }
          ], function (value) { ed.setTextCase(value); });
        } },
      { name: 'textCaseUpper', group: 'inline', label: 'textCaseUpper', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('upper'); } },
      { name: 'textCaseLower', group: 'inline', label: 'textCaseLower', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('lower'); } },
      { name: 'textCaseTitle', group: 'inline', label: 'textCaseTitle', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('title'); } },
      { name: 'textCaseSentence', group: 'inline', label: 'textCaseSentence', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('sentence'); } },

      { name: 'spacing', group: 'text', type: 'popover', label: 'spacing', icon: 'align-left', defaultToolbar: false, noRibbon: true, handlesCode: false,
        popover: function (ed) {
          var cur = ed.getSpacing();
          var fields = [
            ['lineHeight', '1.5'], ['letterSpacing', '0.05em'], ['wordSpacing', '0.1em'],
            ['marginBefore', '0'], ['marginAfter', '12px'], ['firstLineIndent', '0']
          ];
          var wrap = AuroraDocs.make('div', { class: 'aurora-command-form' });
          var inputs = {};
          fields.forEach(function (f) {
            var input = AuroraDocs.make('input', { type: 'text', value: cur[f[0]] || '', placeholder: f[1], 'aria-label': ed.t(f[0]) });
            inputs[f[0]] = input;
            var key = f[0] === 'marginBefore' ? 'spaceBefore' : f[0] === 'marginAfter' ? 'spaceAfter' : f[0];
            wrap.appendChild(formRow(ed, key, input));
          });
          var apply = popoverButton(ed, 'apply', function () {
            var values = {};
            fields.forEach(function (f) { values[f[0]] = inputs[f[0]].value; });
            ed._closePopover(); ed._restoreRange();
            if (!ed.setSpacing(values)) ed.notify(ed.t('spacingInvalid'), 'error');
          });
          var clear = popoverButton(ed, 'clear', function () {
            var values = {};
            fields.forEach(function (f) { values[f[0]] = ''; });
            ed._closePopover(); ed._restoreRange();
            ed.setSpacing(values);
          });
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [clear, apply]));
          return wrap;
        } },

      { name: 'listStyle', group: 'lists', type: 'popover', label: 'listStyle', icon: 'ol', defaultToolbar: false, noRibbon: true, handlesCode: false,
        popover: function (ed) {
          var cur = ed.getListStyle();
          if (!cur) return AuroraDocs.make('div', { class: 'aurora-command-note', text: ed.t('listStyleNone') });
          var wrap = AuroraDocs.make('div', { class: 'aurora-command-form' });
          if (cur.tag === 'ol') {
            var start = AuroraDocs.make('input', { type: 'number', min: '-9999', max: '9999', step: '1', value: String(cur.start),
              'aria-label': ed.t('listStart') });
            var num = AuroraDocs.make('select', { 'aria-label': ed.t('listNumbering') }, [
              ['decimal', 'listDecimal'], ['lower-alpha', 'listLowerAlpha'], ['upper-alpha', 'listUpperAlpha'],
              ['lower-roman', 'listLowerRoman'], ['upper-roman', 'listUpperRoman']
            ].map(function (o) { return AuroraDocs.make('option', { value: o[0], text: ed.t(o[1]) }); }));
            num.value = cur.numbering;
            wrap.appendChild(formRow(ed, 'listStart', start));
            wrap.appendChild(formRow(ed, 'listNumbering', num));
            var cont = popoverButton(ed, 'continueNumbering', function () {
              ed._closePopover(); ed._restoreRange();
              ed.setListStyle({ continue: true, numbering: num.value });
            });
            var apply = popoverButton(ed, 'apply', function () {
              ed._closePopover(); ed._restoreRange();
              ed.setListStyle({ start: start.value, numbering: num.value });
            });
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [cont, apply]));
          } else {
            var bullet = AuroraDocs.make('select', { 'aria-label': ed.t('listBullet') }, [
              ['disc', 'listDisc'], ['circle', 'listCircle'], ['square', 'listSquare'], ['none', 'listNone']
            ].map(function (o) { return AuroraDocs.make('option', { value: o[0], text: ed.t(o[1]) }); }));
            bullet.value = cur.bullet;
            wrap.appendChild(formRow(ed, 'listBullet', bullet));
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [
              popoverButton(ed, 'apply', function () {
                ed._closePopover(); ed._restoreRange();
                ed.setListStyle({ bullet: bullet.value });
              })
            ]));
          }
          return wrap;
        } },

      { name: 'dateTime', group: 'insert', type: 'popover', label: 'dateTime', icon: 'word-count', defaultToolbar: false, noRibbon: true, plainSafe: true,
        popover: function (ed) {
          var now = new Date();
          var mode = AuroraDocs.make('select', { 'aria-label': ed.t('dateTime') }, [
            ['date', 'dateOnly'], ['time', 'timeOnly'], ['datetime', 'dateTimeBoth']
          ].map(function (o) { return AuroraDocs.make('option', { value: o[0], text: ed.t(o[1]) }); }));
          var date = AuroraDocs.make('input', { type: 'date', value: localDateValue(now), 'aria-label': ed.t('dateOnly') });
          var time = AuroraDocs.make('input', { type: 'time', value: localTimeValue(now), 'aria-label': ed.t('timeOnly') });
          var dateRow = formRow(ed, 'dateOnly', date);
          var timeRow = formRow(ed, 'timeOnly', time);
          timeRow.hidden = true;
          mode.addEventListener('change', function () {
            dateRow.hidden = mode.value === 'time';
            timeRow.hidden = mode.value === 'date';
          });
          var wrap = AuroraDocs.make('div', { class: 'aurora-command-form' });
          wrap.appendChild(formRow(ed, 'dateTime', mode));
          wrap.appendChild(dateRow);
          wrap.appendChild(timeRow);
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [
            popoverButton(ed, 'insert', function () {
              var opts = { mode: mode.value, date: date.value, time: time.value };
              ed._closePopover(); ed._restoreRange();
              if (!ed.insertDateTime(opts)) ed.notify(ed.t('dateTimeInvalid'), 'error');
            })
          ]));
          return wrap;
        } },

      { name: 'foreColor', group: 'colour', type: 'color', label: 'foreColor', panelRole: 'group', swatch: '#e11d48',
        popover: function (ed) { return ed._paletteContent(function (c) { ed.applyInlineStyle('color', c); }, 'foreColor'); } },
      { name: 'backColor', group: 'colour', type: 'color', label: 'backColor', panelRole: 'group', swatch: '#fef08a',
        popover: function (ed) { return ed._paletteContent(function (c) { ed.applyInlineStyle('background-color', c); }, 'backColor'); } },

      { name: 'alignLeft', group: 'align', label: 'alignLeft', shortcut: 'Mod+Shift+l', run: function (ed) { ed.setAlign('left'); } },
      { name: 'alignCenter', group: 'align', label: 'alignCenter', shortcut: 'Mod+Shift+e', run: function (ed) { ed.setAlign('center'); } },
      { name: 'alignRight', group: 'align', label: 'alignRight', shortcut: 'Mod+Shift+r', run: function (ed) { ed.setAlign('right'); } },

      { name: 'ul', group: 'lists', shortcut: 'Mod+Shift+8', run: function (ed) { ed.toggleList('ul'); },
        active: function (ed) { return ed._inList('UL'); } },
      { name: 'ol', group: 'lists', shortcut: 'Mod+Shift+7', run: function (ed) { ed.toggleList('ol'); },
        active: function (ed) { return ed._inList('OL'); } },
      { name: 'indent', group: 'lists', shortcut: 'Mod+]', run: function (ed) { ed.indent(); } },
      { name: 'outdent', group: 'lists', shortcut: 'Mod+[', run: function (ed) { ed.outdent(); } },

      { name: 'table', group: 'insert', shortcut: 'Mod+Alt+t', run: function (ed) { ed.openModal('table'); } },
      { name: 'image', group: 'insert', shortcut: 'Mod+Alt+i', run: function (ed) { ed.openModal('image', { target: ed._ctxTarget && ed._ctxTarget.nodeName === 'IMG' ? ed._ctxTarget : null }); } },
      { name: 'link', group: 'insert', shortcut: 'Mod+k', run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); },
        active: function (ed) { return !!ed._linkAtCaret(); } },
      { name: 'video', group: 'insert', shortcut: 'Mod+Alt+v', run: function (ed) { ed.openModal('video'); } },
      { name: 'audio', group: 'insert', shortcut: 'Mod+Alt+a', run: function (ed) { ed.openModal('audio'); } },

      { name: 'code', group: 'view', type: 'button', shortcut: 'Mod+Alt+c', handlesCode: true,
        run: function (ed) { ed.setMode(ed.mode === 'code' ? 'wysiwyg' : 'code'); },
        active: function (ed) { return ed.mode === 'code'; } },

      { name: 'save', group: 'file', shortcut: 'Mod+s', handlesCode: true,
        run: function (ed) { ed.save().catch(function () {}); } },

      { name: 'help', group: 'about', shortcut: 'F1', handlesCode: true, run: function (ed) { ed.openModal('help'); } },
      { name: 'about', group: 'about', handlesCode: true, run: function (ed) { ed.openModal('about'); } }
    ];

    cmds.forEach(function (c) {
      if (c.name === 'table' && !AuroraDocs.hasTables) { return; }   // lite build
      if (c.name === 'undo' || c.name === 'redo') { c.handlesCode = false; }
      if (self.features[c.name] === false) { return; }
      self.commands.set(c.name, Object.assign({ type: 'button', label: c.name }, c));
    });
    // Commands that should not be shown in the toolbar (their shortcuts still work).
    // Handled by the 'hidden' flag set through features / addCommand.
    this.commands.forEach(function (cmd) {
      if (cmd.name === 'clear' && !cmd.label) cmd.label = 'clear';
    });
  };

  /** Inserts a localized <time datetime> for a date, a time or both. */
  P.insertDateTime = function (options) {
    var opts = options instanceof Date ? { mode: 'datetime', value: options } : Object.assign({}, options || {});
    var now = opts.value instanceof Date ? opts.value : new Date();
    var mode = opts.mode || 'date';
    if (mode !== 'date' && mode !== 'time' && mode !== 'datetime') return false;
    var dateStr = opts.date ? String(opts.date) : localDateValue(now);
    var timeStr = opts.time ? String(opts.time) : localTimeValue(now);
    var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    var tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
    if (mode !== 'time' && !dm) return false;
    if (mode !== 'date' && !tm) return false;
    var y = dm ? Number(dm[1]) : now.getFullYear();
    var mo = dm ? Number(dm[2]) : now.getMonth() + 1;
    var d = dm ? Number(dm[3]) : now.getDate();
    var hh = tm ? Number(tm[1]) : now.getHours();
    var mm = tm ? Number(tm[2]) : now.getMinutes();
    var ss = tm && tm[3] ? Number(tm[3]) : 0;
    var date = new Date(y, mo - 1, d, hh, mm, ss);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d
      || hh > 23 || mm > 59 || ss > 59) return false;
    var datetime;
    if (mode === 'date') datetime = dateStr;
    else if (mode === 'time') datetime = pad2(hh) + ':' + pad2(mm) + (tm && tm[3] ? ':' + pad2(ss) : '');
    else {
      var off = -date.getTimezoneOffset();
      var sign = off >= 0 ? '+' : '-';
      var abs = Math.abs(off);
      datetime = dateStr + 'T' + pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss)
        + sign + pad2(Math.floor(abs / 60)) + ':' + pad2(abs % 60);
    }
    var locale = opts.locale || this.options.lang || (document.documentElement && document.documentElement.lang) || undefined;
    var display;
    try {
      if (mode === 'date') display = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date);
      else if (mode === 'time') display = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date);
      else display = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    } catch (e) {
      if (mode === 'date') display = dateStr;
      else if (mode === 'time') display = pad2(hh) + ':' + pad2(mm);
      else display = dateStr + ' ' + pad2(hh) + ':' + pad2(mm);
    }
    var esc = AuroraDocs.escapeText;
    this.insertHTML('<time datetime="' + esc(datetime) + '">' + esc(display) + '</time>');
    return true;
  };

  /** True when the caret is inside a list of the given tag (UL or OL). */
  P._inList = function (tag) {
    var r = this._currentRange();
    if (!r) return false;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === tag) return true;
      n = n.parentNode;
    }
    return false;
  };

  /** The <img> around the caret, if any. */
  P._imageAtCaret = function () {
    var r = this._currentRange();
    if (!r) return null;
    if (r.startContainer.nodeName === 'IMG') return r.startContainer;
    if (r.startContainer.nodeType === 1) {
      var at = r.startContainer.childNodes[r.startOffset];
      if (at && at.nodeName === 'IMG') return at;
    }
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === 'IMG') return n;
      n = n.parentNode;
    }
    return null;
  };

  /** The <a> around the caret, if any. */
  P._linkAtCaret = function () {
    var r = this._currentRange();
    if (!r) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      // Footnote references and their back-links are not links to edit: the footnotes plugin owns them.
      if (n.nodeName === 'A' && !(n.closest && n.closest('sup.footnote-ref, section.footnotes'))) return n;
      n = n.parentNode;
    }
    return null;
  };

  /** Run a registered command by name (for plugins and external callers). */
  P.exec = function (name, arg) {
    var cmd = this.commands.get(name);
    if (!cmd) throw new Error('AuroraDocs: no command "' + name + '"');
    if (typeof cmd.run === 'function') return cmd.run.call(cmd, this, null, arg);
  };

  /** Rebuilds the core command list when a feature flag changes after init. */
  P._refreshCoreCommands = function () {
    this._registerCoreCommands();
    this._renderToolbar();
  };
})(window.AuroraDocs);


/* ===== aurora-extras.js ===== */
/* AuroraDocs — extra commands: subscript/superscript, horizontal rule, code block,
 * block quote, justify, fullscreen, print, read-only, autosave and special characters.
 * Loaded after the core, before the UI is built. Nothing here uses document.execCommand().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  var EXTRA_FEATURES = {
    sub: true, sup: true, hr: true, codeBlock: true, quote: true, justify: true,
    fullscreen: true, print: true, readOnly: true, emoji: true, commandPalette: true, unlink: true
  };

  // [character, English name, German name, search keywords]
  var EMOJI = [
    ['😀', 'Grinning face', 'Grinsendes Gesicht', 'happy smile laugh grin'],
    ['😂', 'Face with tears of joy', 'Gesicht mit Freudentränen', 'laugh tears funny lol joy'],
    ['😍', 'Smiling face with heart-eyes', 'Lächelndes Gesicht mit Herzaugen', 'love heart eyes adore'],
    ['🤔', 'Thinking face', 'Nachdenkendes Gesicht', 'think consider hmm wonder'],
    ['👍', 'Thumbs up', 'Daumen hoch', 'good ok like yes approve'],
    ['👏', 'Clapping hands', 'Klatschende Hände', 'applause clap bravo praise'],
    ['🎉', 'Party popper', 'Partyknaller', 'party celebrate confetti tada'],
    ['🔥', 'Fire', 'Feuer', 'hot flame trend'],
    ['✅', 'Check mark button', 'Häkchen', 'done check tick yes complete'],
    ['❌', 'Cross mark', 'Kreuz', 'no wrong cross delete error'],
    ['⚠️', 'Warning', 'Warnung', 'alert caution danger warning'],
    ['ℹ️', 'Information', 'Information', 'info about help'],
    ['💡', 'Light bulb', 'Glühbirne', 'idea light bulb tip bright'],
    ['📌', 'Pushpin', 'Reißzwecke', 'pin mark keep'],
    ['📎', 'Paperclip', 'Büroklammer', 'attach clip'],
    ['🔗', 'Link', 'Verknüpfung', 'url chain connect'],
    ['📷', 'Camera', 'Kamera', 'photo picture shoot'],
    ['📝', 'Memo', 'Notiz', 'note write edit'],
    ['⭐', 'Star', 'Stern', 'favorite rate shine'],
    ['❤️', 'Red heart', 'Rotes Herz', 'love heart red like'],
    ['😊', 'Smiling face with smiling eyes', 'Lächelndes Gesicht mit lachenden Augen', 'happy smile glad'],
    ['😁', 'Beaming face with smiling eyes', 'Strahlendes Gesicht mit lachenden Augen', 'grin happy smile'],
    ['😉', 'Winking face', 'Zwinkerndes Gesicht', 'wink joke flirt'],
    ['😎', 'Smiling face with sunglasses', 'Lächelndes Gesicht mit Sonnenbrille', 'cool chill'],
    ['🥳', 'Partying face', 'Partygesicht', 'celebrate party'],
    ['😢', 'Crying face', 'Weinendes Gesicht', 'sad tear cry'],
    ['😭', 'Loudly crying face', 'Laut weinendes Gesicht', 'sob cry sad'],
    ['😡', 'Pouting face', 'Verärgertes Gesicht', 'angry mad rage'],
    ['😱', 'Face screaming in fear', 'Angstschreiendes Gesicht', 'shock scream fear'],
    ['😴', 'Sleeping face', 'Schlafendes Gesicht', 'sleep tired'],
    ['🙃', 'Upside-down face', 'Umgedrehtes Gesicht', 'silly ironic'],
    ['🤗', 'Smiling face with open hands', 'Lächelndes Gesicht mit offenen Händen', 'hug welcome'],
    ['🤝', 'Handshake', 'Handschlag', 'deal agreement partner'],
    ['🙏', 'Folded hands', 'Gefaltete Hände', 'please thanks pray'],
    ['👋', 'Waving hand', 'Winkende Hand', 'hello hi bye wave'],
    ['👌', 'OK hand', 'OK-Zeichen', 'ok good perfect yes'],
    ['✌️', 'Victory hand', 'Victory-Zeichen', 'peace win'],
    ['🤞', 'Crossed fingers', 'Gekreuzte Finger', 'luck hope'],
    ['💪', 'Flexed biceps', 'Angespannte Arme', 'strong muscle power'],
    ['🙌', 'Raising hands', 'Erhobene Hände', 'hooray celebrate'],
    ['👀', 'Eyes', 'Augen', 'look see watch'],
    ['🧠', 'Brain', 'Gehirn', 'think smart idea'],
    ['💔', 'Broken heart', 'Gebrochenes Herz', 'sad love breakup'],
    ['💯', 'Hundred points', 'Hundert Punkte', 'perfect score hundred'],
    ['👎', 'Thumbs down', 'Daumen runter', 'bad no dislike'],
    ['🫶', 'Heart hands', 'Herzhände', 'love heart hands'],
    ['🫰', 'Hand with index finger and thumb crossed', 'Hand mit gekreuztem Zeigefinger und Daumen', 'finger heart money'],
    ['🫱', 'Rightwards hand', 'Nach rechts weisende Hand', 'hand right offer'],
    ['🫲', 'Leftwards hand', 'Nach links weisende Hand', 'hand left'],
    ['🫳', 'Palm down hand', 'Handfläche nach unten', 'hand down drop'],
    ['🫴', 'Palm up hand', 'Handfläche nach oben', 'hand up lift offer'],
    ['👊', 'Oncoming fist', 'Faust', 'punch fist'],
    ['✊', 'Raised fist', 'Erhobene Faust', 'fist power'],
    ['🤛', 'Left-facing fist', 'Nach links gerichtete Faust', 'fist'],
    ['🤜', 'Right-facing fist', 'Nach rechts gerichtete Faust', 'fist'],
    ['👐', 'Open hands', 'Offene Hände', 'open hug'],
    ['🤲', 'Palms up together', 'Handflächen nach oben', 'pray offer'],
    ['☝️', 'Index pointing up', 'Nach oben zeigender Finger', 'one point'],
    ['👉', 'Backhand index pointing right', 'Nach rechts zeigender Finger', 'right point'],
    ['👈', 'Backhand index pointing left', 'Nach links zeigender Finger', 'left point'],
    ['👆', 'Backhand index pointing up', 'Nach oben zeigender Finger', 'up point'],
    ['👇', 'Backhand index pointing down', 'Nach unten zeigender Finger', 'down point'],
    ['🖐️', 'Hand with fingers splayed', 'Hand mit gespreizten Fingern', 'stop hand'],
    ['✋', 'Raised hand', 'Erhobene Hand', 'stop high five'],
    ['🖖', 'Vulcan salute', 'Vulkanischer Gruß', 'spock'],
    ['🤚', 'Raised back of hand', 'Erhobene Handrückseite', 'hand'],
    ['🤟', 'Love-you gesture', 'Ich-liebe-dich-Geste', 'love'],
    ['🤘', 'Sign of the horns', 'Teufelsgeste', 'rock'],
    ['🤙', 'Call me hand', 'Anruf-Geste', 'call shaka'],
    ['🧡', 'Orange heart', 'Oranges Herz', 'love'],
    ['💛', 'Yellow heart', 'Gelbes Herz', 'love'],
    ['💚', 'Green heart', 'Grünes Herz', 'love'],
    ['💙', 'Blue heart', 'Blaues Herz', 'love'],
    ['💜', 'Purple heart', 'Lila Herz', 'love'],
    ['🖤', 'Black heart', 'Schwarzes Herz', 'love'],
    ['🤍', 'White heart', 'Weißes Herz', 'love'],
    ['🐶', 'Dog face', 'Hundegesicht', 'dog pet puppy'],
    ['🐱', 'Cat face', 'Katzengesicht', 'cat pet kitty'],
    ['🐭', 'Mouse face', 'Mäusegesicht', 'mouse'],
    ['🦊', 'Fox', 'Fuchs', 'clever'],
    ['🐻', 'Bear', 'Bär', 'bear'],
    ['🐼', 'Panda', 'Panda', 'bear'],
    ['🐨', 'Koala', 'Koala', 'koala'],
    ['🐷', 'Pig face', 'Schweinegesicht', 'pig'],
    ['🐸', 'Frog', 'Frosch', 'frog'],
    ['🐵', 'Monkey face', 'Affengesicht', 'monkey'],
    ['🦁', 'Lion', 'Löwe', 'lion'],
    ['🐝', 'Honeybee', 'Honigbiene', 'bee'],
    ['🦋', 'Butterfly', 'Schmetterling', 'butterfly'],
    ['🐢', 'Turtle', 'Schildkröte', 'slow'],
    ['🐬', 'Dolphin', 'Delfin', 'dolphin'],
    ['🐳', 'Spouting whale', 'Spritzender Wal', 'whale'],
    ['🌸', 'Cherry blossom', 'Kirschblüte', 'flower spring'],
    ['🌻', 'Sunflower', 'Sonnenblume', 'flower sun'],
    ['🌹', 'Rose', 'Rose', 'flower love'],
    ['🌱', 'Seedling', 'Sämling', 'plant grow new'],
    ['🌳', 'Deciduous tree', 'Laubbaum', 'tree nature'],
    ['🍀', 'Four leaf clover', 'Glücksklee', 'luck clover'],
    ['🍎', 'Red apple', 'Roter Apfel', 'apple fruit'],
    ['🍕', 'Pizza', 'Pizza', 'food'],
    ['🎂', 'Birthday cake', 'Geburtstagstorte', 'cake birthday'],
    ['☕', 'Hot beverage', 'Heißes Getränk', 'coffee tea hot'],
    ['🍺', 'Beer mug', 'Bierkrug', 'beer drink'],
    ['🍻', 'Clinking beer mugs', 'Anstoßende Bierkrüge', 'cheers beer'],
    ['🚀', 'Rocket', 'Rakete', 'launch space fast'],
    ['✈️', 'Airplane', 'Flugzeug', 'fly travel plane'],
    ['🚗', 'Automobile', 'Auto', 'car drive'],
    ['🚲', 'Bicycle', 'Fahrrad', 'bike cycle'],
    ['🏠', 'House', 'Haus', 'home building'],
    ['🏢', 'Office building', 'Bürogebäude', 'office work building'],
    ['🗺️', 'World map', 'Weltkarte', 'map world travel'],
    ['🧭', 'Compass', 'Kompass', 'direction navigate'],
    ['🌍', 'Globe showing Europe-Africa', 'Globus Europa-Afrika', 'world earth globe'],
    ['☀️', 'Sun', 'Sonne', 'sunny day bright'],
    ['🌙', 'Crescent moon', 'Mondsichel', 'moon night'],
    ['🌟', 'Glowing star', 'Leuchtender Stern', 'shine sparkle'],
    ['✨', 'Sparkles', 'Funkeln', 'magic shine new'],
    ['⚡', 'High voltage', 'Hochspannung', 'lightning zap power'],
    ['🌈', 'Rainbow', 'Regenbogen', 'colors pride'],
    ['🌊', 'Water wave', 'Welle', 'sea ocean'],
    ['❄️', 'Snowflake', 'Schneeflocke', 'snow cold winter'],
    ['☁️', 'Cloud', 'Wolke', 'cloudy weather'],
    ['🌧️', 'Cloud with rain', 'Regenwolke', 'rain weather'],
    ['🎯', 'Bullseye', 'Zielscheibe', 'target goal aim'],
    ['🏆', 'Trophy', 'Pokal', 'win prize award'],
    ['🏅', 'Sports medal', 'Sportmedaille', 'medal win award'],
    ['⚽', 'Soccer ball', 'Fußball', 'football sport ball'],
    ['🏀', 'Basketball', 'Basketball', 'sport ball'],
    ['🎾', 'Tennis', 'Tennis', 'sport ball'],
    ['🎮', 'Video game', 'Videospiel', 'game play controller'],
    ['🎵', 'Musical note', 'Musiknote', 'music sound'],
    ['🎶', 'Musical notes', 'Musiknoten', 'music song'],
    ['🎨', 'Artist palette', 'Farbpalette', 'art paint design'],
    ['📚', 'Books', 'Bücher', 'read study library'],
    ['📖', 'Open book', 'Aufgeschlagenes Buch', 'read study'],
    ['✏️', 'Pencil', 'Bleistift', 'write edit draw'],
    ['🖊️', 'Pen', 'Stift', 'write ink'],
    ['📅', 'Calendar', 'Kalender', 'date schedule'],
    ['📈', 'Chart increasing', 'Aufsteigendes Diagramm', 'growth up graph'],
    ['📉', 'Chart decreasing', 'Absteigendes Diagramm', 'loss down graph'],
    ['📊', 'Bar chart', 'Balkendiagramm', 'stats graph'],
    ['💰', 'Money bag', 'Geldsack', 'money cash rich'],
    ['💳', 'Credit card', 'Kreditkarte', 'pay card money'],
    ['🛒', 'Shopping cart', 'Einkaufswagen', 'buy shop'],
    ['🔒', 'Locked', 'Verriegelt', 'lock secure private'],
    ['🔓', 'Unlocked', 'Entriegelt', 'open unlock'],
    ['🔑', 'Key', 'Schlüssel', 'password access'],
    ['🔔', 'Bell', 'Glocke', 'notify alert'],
    ['📣', 'Megaphone', 'Megafon', 'announce shout'],
    ['📢', 'Loudspeaker', 'Lautsprecher', 'announce loud'],
    ['✉️', 'Envelope', 'Briefumschlag', 'mail email letter'],
    ['📩', 'Incoming envelope', 'Eingehender Briefumschlag', 'mail receive'],
    ['📞', 'Telephone receiver', 'Telefonhörer', 'call phone'],
    ['📱', 'Mobile phone', 'Mobiltelefon', 'smartphone'],
    ['💻', 'Laptop', 'Laptop', 'computer work'],
    ['🖥️', 'Desktop computer', 'Desktop-Computer', 'monitor'],
    ['🖨️', 'Printer', 'Drucker', 'print'],
    ['💾', 'Floppy disk', 'Diskette', 'save disk'],
    ['📁', 'File folder', 'Ordner', 'folder file'],
    ['📂', 'Open file folder', 'Geöffneter Ordner', 'folder open file'],
    ['📄', 'Page facing up', 'Dokumentseite', 'document page file'],
    ['📋', 'Clipboard', 'Klemmbrett', 'list'],
    ['🗑️', 'Wastebasket', 'Papierkorb', 'delete trash bin'],
    ['⏰', 'Alarm clock', 'Wecker', 'alarm time clock'],
    ['⏱️', 'Stopwatch', 'Stoppuhr', 'timer'],
    ['⏳', 'Hourglass not done', 'Sanduhr', 'wait time'],
    ['🔍', 'Magnifying glass tilted left', 'Lupe nach links', 'search find zoom'],
    ['🔎', 'Magnifying glass tilted right', 'Lupe nach rechts', 'search find zoom'],
    ['🛠️', 'Hammer and wrench', 'Hammer und Schraubenschlüssel', 'tools settings fix'],
    ['⚙️', 'Gear', 'Zahnrad', 'settings options'],
    ['🧩', 'Puzzle piece', 'Puzzleteil', 'puzzle solve'],
    ['💬', 'Speech balloon', 'Sprechblase', 'chat comment'],
    ['💭', 'Thought balloon', 'Gedankenblase', 'think thought idea'],
    ['✔️', 'Check mark', 'Haken', 'check done tick yes'],
    ['❗', 'Exclamation mark', 'Ausrufezeichen', 'alert important'],
    ['❓', 'Question mark', 'Fragezeichen', 'ask question help'],
    ['‼️', 'Double exclamation mark', 'Doppeltes Ausrufezeichen', 'urgent alert'],
    ['➕', 'Plus', 'Plus', 'add'],
    ['➖', 'Minus', 'Minus', 'subtract'],
    ['✖️', 'Multiply', 'Mal', 'times multiply'],
    ['➗', 'Divide', 'Geteilt', 'divide'],
    ['🔄', 'Refresh button', 'Aktualisieren', 'reload repeat refresh'],
    ['🔁', 'Repeat button', 'Wiederholen', 'loop repeat'],
    ['▶️', 'Play button', 'Wiedergabe', 'play start'],
    ['⏸️', 'Pause button', 'Pause', 'stop'],
    ['⏹️', 'Stop button', 'Stopp', 'stop'],
    ['⏭️', 'Next track button', 'Nächster Titel', 'next skip'],
    ['🔴', 'Red circle', 'Roter Kreis', 'red dot'],
    ['🟢', 'Green circle', 'Grüner Kreis', 'green dot'],
    ['🔵', 'Blue circle', 'Blauer Kreis', 'blue dot'],
    ['⚫', 'Black circle', 'Schwarzer Kreis', 'black dot'],
    ['⚪', 'White circle', 'Weißer Kreis', 'white dot'],
    ['🫠', 'Melting face', 'Schmelzendes Gesicht', 'melt hot embarrassed'],
    ['🫡', 'Saluting face', 'Salutierendes Gesicht', 'salute respect yes'],
    ['🫢', 'Face with open eyes and hand over mouth', 'Gesicht mit offenen Augen und Hand über dem Mund', 'surprise shock gasp'],
    ['🫣', 'Face with peeking eye', 'Gesicht mit spähendem Auge', 'peek shy scared'],
    ['🫤', 'Face with diagonal mouth', 'Gesicht mit schrägem Mund', 'unsure confused skeptical'],
    ['🫥', 'Dotted line face', 'Gesicht mit gestrichelter Linie', 'invisible hidden quiet'],
    ['🥹', 'Face holding back tears', 'Gesicht mit zurückgehaltenen Tränen', 'touched grateful proud'],
    ['🫨', 'Shaking face', 'Zitterndes Gesicht', 'shock vibrate earthquake'],
    ['🫷', 'Leftwards pushing hand', 'Nach links drückende Hand', 'push stop left'],
    ['🫸', 'Rightwards pushing hand', 'Nach rechts drückende Hand', 'push stop right'],
    ['🫵', 'Index pointing at viewer', 'Auf den Betrachter zeigender Finger', 'you point accuse'],
    ['🪿', 'Goose', 'Gans', 'bird honk'],
    ['🫎', 'Moose', 'Elch', 'animal antlers'],
    ['🪸', 'Coral', 'Koralle', 'reef sea ocean'],
    ['🪼', 'Jellyfish', 'Qualle', 'sea ocean sting'],
    ['🪷', 'Lotus', 'Lotosblume', 'flower calm yoga'],
    ['🪴', 'Potted plant', 'Topfpflanze', 'plant home green'],
    ['🫐', 'Blueberries', 'Blaubeeren', 'berry fruit'],
    ['🫑', 'Bell pepper', 'Paprika', 'pepper vegetable'],
    ['🫘', 'Beans', 'Bohnen', 'bean food'],
    ['🫚', 'Ginger', 'Ingwer', 'spice root'],
    ['🫛', 'Pea pod', 'Erbsenschote', 'pea vegetable'],
    ['🪩', 'Mirror ball', 'Discokugel', 'disco party dance'],
    ['🪄', 'Magic wand', 'Zauberstab', 'magic spell wizard'],
    ['🫙', 'Jar', 'Einmachglas', 'container storage'],
    ['🪟', 'Window', 'Fenster', 'glass view']
  ];
  // German search words that the German name does not already contain, keyed by character.
  var DE_KEYWORDS = {
    '😀': 'glücklich fröhlich lachen freude', '😂': 'lachen weinen witzig spaß',
    '😍': 'liebe verliebt schwärmen', '🤔': 'überlegen zweifeln grübeln',
    '👍': 'gut einverstanden zustimmen super', '👏': 'applaus beifall klatschen',
    '🎉': 'feiern party konfetti gratulation', '🔥': 'heiß flamme angesagt',
    '✅': 'fertig erledigt richtig', '❌': 'falsch nein fehler löschen',
    '⚠️': 'warnung achtung gefahr', '💡': 'idee tipp einfall',
    '📌': 'merken anheften', '📎': 'anhang befestigen', '📷': 'foto bild',
    '📝': 'schreiben bearbeiten', '⭐': 'favorit bewerten', '❤️': 'liebe',
    '😊': 'glücklich lächeln zufrieden', '😁': 'grinsen freude strahlen',
    '😉': 'zwinkern scherz', '😎': 'cool lässig', '🥳': 'feiern gratulation',
    '😢': 'traurig weinen', '😭': 'traurig schluchzen weinen', '😡': 'wütend sauer ärger',
    '😱': 'schock angst erschrecken', '😴': 'müde schlafen', '🙃': 'ironisch albern',
    '🤗': 'umarmung willkommen umarmen', '🤝': 'vereinbarung handel abmachung',
    '🙏': 'bitte danke beten', '👋': 'hallo tschüss winken', '👌': 'perfekt einverstanden gut',
    '✌️': 'frieden sieg', '🤞': 'glück hoffnung', '💪': 'stark kraft muskel',
    '🙌': 'jubel feiern hurra', '👀': 'schauen sehen beobachten', '🧠': 'denken klug verstand',
    '💔': 'trennung traurig liebeskummer', '💯': 'perfekt hundert', '👎': 'schlecht nein ablehnen',
    '🫶': 'liebe', '👊': 'schlag faust', '✊': 'faust kraft', '☝️': 'eins zeigen hinweis',
    '👉': 'rechts zeigen hinweis', '👈': 'links zeigen hinweis', '👆': 'oben zeigen',
    '👇': 'unten zeigen', '✋': 'halt stopp', '🖖': 'gruß spock',
    '🐶': 'hund haustier', '🐱': 'katze haustier', '🐻': 'bär tier', '🐼': 'panda bär',
    '🐸': 'frosch tier', '🦁': 'löwe tier', '🐝': 'biene insekt', '🦋': 'schmetterling insekt',
    '🐢': 'schildkröte langsam', '🐬': 'delfin meer', '🌸': 'blüte frühling blume',
    '🌻': 'blume sonne', '🌹': 'blume liebe', '🌱': 'pflanze wachsen neu', '🌳': 'baum natur',
    '🍀': 'glück klee', '🍎': 'apfel obst', '🍕': 'essen', '🎂': 'kuchen geburtstag',
    '☕': 'kaffee tee heiß', '🍺': 'bier trinken', '🍻': 'prost bier anstoßen',
    '🚀': 'start rakete weltraum schnell', '✈️': 'flugzeug reise fliegen', '🚗': 'auto fahren',
    '🚲': 'fahrrad rad', '🏠': 'zuhause haus wohnen', '🏢': 'büro arbeit firma',
    '🗺️': 'karte reise welt', '🌍': 'welt erde', '☀️': 'sonne sonnig', '🌙': 'mond nacht',
    '🌟': 'glanz funkeln', '✨': 'zauber glanz neu funkelnd', '⚡': 'blitz strom energie',
    '🌈': 'farben', '🌊': 'meer welle wasser', '❄️': 'schnee kalt winter',
    '☁️': 'wolke wetter', '🌧️': 'regen wetter', '🎯': 'ziel treffer',
    '🏆': 'sieg gewinn', '🏅': 'medaille sieg auszeichnung', '⚽': 'fußball sport',
    '🏀': 'basketball sport', '🎾': 'tennis sport', '🎮': 'spiel spielen konsole',
    '🎵': 'musik ton', '🎶': 'musik lied', '🎨': 'kunst malen farben',
    '📚': 'lesen bücher lernen', '📖': 'lesen buch lernen', '✏️': 'schreiben zeichnen stift',
    '🖊️': 'schreiben stift', '📅': 'datum termin', '📈': 'wachstum steigen diagramm',
    '📉': 'verlust sinken diagramm', '📊': 'statistik diagramm', '💰': 'geld reich kasse',
    '💳': 'bezahlen karte geld', '🛒': 'kaufen einkaufen', '🔒': 'sperren sicher privat',
    '🔓': 'öffnen entsperren', '🔑': 'schlüssel passwort zugang', '🔔': 'benachrichtigung glocke',
    '📣': 'ansage rufen', '📢': 'ansage laut', '✉️': 'brief email post',
    '📞': 'anruf telefon', '📱': 'handy smartphone', '💻': 'computer arbeiten',
    '💾': 'speichern diskette', '📁': 'ordner datei', '📄': 'dokument datei seite',
    '🗑️': 'löschen müll', '⏰': 'wecker uhr zeit', '⏱️': 'stoppuhr zeit', '⏳': 'warten zeit',
    '🔍': 'suchen finden', '🔎': 'suchen finden', '⚙️': 'einstellungen optionen',
    '🧩': 'puzzle lösen', '💬': 'chat kommentar', '💭': 'gedanke idee',
    '✔️': 'erledigt richtig', '❗': 'wichtig achtung', '❓': 'frage fragen',
    '➕': 'hinzufügen plus', '➖': 'abziehen minus', '🔄': 'aktualisieren wiederholen',
    '🔁': 'wiederholen schleife', '▶️': 'start abspielen', '⏸️': 'pause anhalten',
    '⏹️': 'stopp anhalten', '🔴': 'rot punkt', '🟢': 'grün punkt', '🔵': 'blau punkt',
    '⚫': 'schwarz punkt', '⚪': 'weiß punkt',
    '🫠': 'schmelzen heiß peinlich', '🫡': 'respekt ja', '🫢': 'überrascht schock',
    '🫣': 'spähen schüchtern angst', '🫤': 'unsicher verwirrt zweifel',
    '🫥': 'unsichtbar versteckt still', '🥹': 'gerührt dankbar stolz',
    '🫨': 'schock zittern erdbeben', '🫷': 'drücken stopp links',
    '🫸': 'drücken stopp rechts', '🫵': 'du zeigen anklagen',
    '🪿': 'vogel', '🫎': 'tier geweih', '🪸': 'riff meer',
    '🪼': 'meer quallen', '🪷': 'blume ruhe yoga', '🪴': 'pflanze zuhause grün',
    '🫐': 'beere obst', '🫑': 'gemüse', '🫘': 'bohne essen',
    '🫚': 'gewürz wurzel', '🫛': 'erbse gemüse', '🪩': 'disco feiern tanzen',
    '🪄': 'magie zauber', '🫙': 'glas behälter', '🪟': 'glas sicht'
  };
  // Characters that take a skin-tone modifier.
  var TONES = [
    { mod: '', key: 'emojiToneDefault', color: 'linear-gradient(135deg, #f4d7b8 50%, #5c3a21 50%)' },
    { mod: '🏻', key: 'emojiToneLight', color: '#f7d7b5' },
    { mod: '🏼', key: 'emojiToneMediumLight', color: '#e8b98a' },
    { mod: '🏽', key: 'emojiToneMedium', color: '#d29b68' },
    { mod: '🏾', key: 'emojiToneMediumDark', color: '#b07a4a' },
    { mod: '🏿', key: 'emojiToneDark', color: '#5c3a21' }
  ];
  var TONE_CAPABLE = {};
      ('👍 👏 👋 ✌️ 🤞 🙏 🤝 💪 🙌 👌 👎 🫶 🫰 🫱 🫲 🫳 🫴 👊 ✊ 🤛 🤜 👐 🤲 ☝️ 👉 👈 👆 👇 🖐️ ✋ 🖖 🤚 🤟 🤘 🤙 🫷 🫸 🫵')
    .split(' ').forEach(function (ch) { TONE_CAPABLE[ch] = true; });
  function toneChar(ch, tone) {
    if (!tone || !TONE_CAPABLE[ch]) return ch;
    // Emoji modifier sequences do not carry a variation selector after the tone.
    return ch.replace(/\uFE0F$/, '') + tone;
  }
  var SPECIAL = [
    ['—', 'Em dash', 'Gedankenstrich'], ['–', 'En dash', 'Halbgeviertstrich'],
    ['…', 'Ellipsis', 'Auslassungspunkte'], ['©', 'Copyright sign', 'Urheberrechtszeichen'],
    ['®', 'Registered sign', 'Eingetragenes Warenzeichen'], ['™', 'Trademark sign', 'Warenzeichen'],
    ['€', 'Euro sign', 'Euro-Zeichen'], ['£', 'Pound sign', 'Pfundzeichen'],
    ['¥', 'Yen sign', 'Yen-Zeichen'], ['§', 'Section sign', 'Paragraphenzeichen'],
    ['¶', 'Pilcrow sign', 'Absatzzeichen'], ['•', 'Bullet', 'Aufzählungszeichen'],
    ['←', 'Left arrow', 'Pfeil nach links'], ['→', 'Right arrow', 'Pfeil nach rechts'],
    ['↑', 'Up arrow', 'Pfeil nach oben'], ['↓', 'Down arrow', 'Pfeil nach unten'],
    ['≈', 'Almost equal to', 'Ungefähr gleich'], ['≠', 'Not equal to', 'Ungleich'],
    ['≤', 'Less than or equal to', 'Kleiner oder gleich'], ['≥', 'Greater than or equal to', 'Größer oder gleich'],
    ['±', 'Plus-minus sign', 'Plus-minus-Zeichen'], ['×', 'Multiplication sign', 'Malzeichen'],
    ['÷', 'Division sign', 'Divisionszeichen'], ['°', 'Degree sign', 'Gradzeichen'],
    ['½', 'One half', 'Ein Halb'], ['¼', 'One quarter', 'Ein Viertel'],
    ['¾', 'Three quarters', 'Drei Viertel'], ['“', 'Left double quotation mark', 'Anführungszeichen unten'],
    ['”', 'Right double quotation mark', 'Anführungszeichen oben'], ['‘', 'Left single quotation mark', 'Einfaches Anführungszeichen unten'],
    ['’', 'Right single quotation mark', 'Einfaches Anführungszeichen oben']
  ];

  /* ---------- commands (added to the core command registry) ---------- */

  P._registerExtraCommands = function () {
    var self = this;
    var extra = [
      { name: 'sub', group: 'inline', shortcut: 'Mod+,', label: 'sub', run: function (ed) { ed.toggleInline('sub'); },
        active: function (ed) { return ed.isInlineActive('sub'); } },
      { name: 'sup', group: 'inline', shortcut: 'Mod+.', label: 'sup', run: function (ed) { ed.toggleInline('sup'); },
        active: function (ed) { return ed.isInlineActive('sup'); } },
      { name: 'hr', group: 'insert', label: 'hr', run: function (ed) { ed.insertHorizontalRule(); } },
      { name: 'pageBreak', group: 'insert', label: 'pageBreak', icon: 'hr', handlesCode: false,
        run: function (ed) { ed.insertPageBreak(); } },
      { name: 'codeBlock', group: 'insert', label: 'codeBlock', shortcut: 'Mod+Alt+p', run: function (ed) { ed.toggleCodeBlock(); },
        active: function (ed) { return ed.getBlockType() === 'pre'; } },
      { name: 'quote', group: 'text', label: 'quote', shortcut: 'Mod+Shift+q', run: function (ed) { ed.toggleBlockQuote(); },
        active: function (ed) { return ed.getBlockType() === 'blockquote'; } },
      { name: 'justify', group: 'align', type: 'popover', label: 'justify', handlesCode: false,
        popover: function (ed) {
          var self = ed;
          var items = [
            { label: self.t('alignLeft') || 'Left', value: 'left' },
            { label: self.t('alignCenter') || 'Centre', value: 'center' },
            { label: self.t('alignRight') || 'Right', value: 'right' },
            { label: self.t('justifyAlign') || 'Justify', value: 'justify' }
          ];
          return self._listPopover(items, function (value) { self.setAlign(value); });
        } },
      { name: 'fullscreen', group: 'view', type: 'button', label: 'fullscreen', shortcut: 'F11', handlesCode: true,
        run: function (ed) { ed.toggleFullscreen(); },
        active: function (ed) { return !!ed._fullscreen; } },
      { name: 'print', group: 'file', label: 'print', shortcut: 'Mod+p', handlesCode: true, run: function (ed) { ed.print(); } },
      { name: 'commandPalette', group: 'view', label: 'commandPalette', icon: 'search', shortcut: 'Mod+Shift+p', handlesCode: true,
        run: function (ed) { ed.openCommandPalette(); } },
      { name: 'customizeToolbar', group: 'view', label: 'customizeToolbar', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openToolbarCustomize(); } },
      { name: 'customizeRibbon', group: 'view', label: 'customizeRibbon', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openRibbonCustomize(); } },
      { name: 'linkEdit', group: 'link', label: 'link', icon: 'link', hidden: true, contextual: 'link', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); } },
      { name: 'unlink', group: 'link', label: 'unlink', icon: 'unlink', hidden: true, contextual: 'link', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) {
          var a = ed._linkAtCaret();
          if (a) { ed._pushHistory(); AuroraDocs.unwrap(a); ed.afterEdit(); }
        } },
      { name: 'imageEdit', group: 'image', label: 'editImage', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) { var img = ed._imageAtCaret(); if (img) ed.openModal('image', { target: img }); } },
      { name: 'imageRemove', group: 'image', label: 'removeMedia', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) {
          var img = ed._imageAtCaret();
          if (img) ed._removeImage(img);
        } },
      { name: 'readOnly', group: 'view', type: 'button', label: 'readOnly', handlesCode: true,
        run: function (ed) { ed.setReadOnly(!ed.isReadOnly()); },
        active: function (ed) { return ed.isReadOnly(); } },
      { name: 'emoji', group: 'insert', type: 'popover', label: 'emoji', handlesCode: false,
        defaultToolbar: false, panelRole: 'group',
        popover: function (ed) { return ed._charPopover(); } }
    ];
    extra.forEach(function (c) {
      if (self.features[c.name] === false) return;
      self.commands.set(c.name, Object.assign({ type: 'button' }, c));
    });
  };

  /**
   * Print settings, shared by print() and printPreview():
   *
   *   pageSize   'auto' (the browser's default), 'A4', 'Letter', 'Legal', …; when the
   *              paginator creates pages, 'auto' uses A4 because no browser exposes its
   *              default paper size. With no header, footer or page numbers, it stays auto.
   *   margin     any CSS length, or { top, right, bottom, left }
   *   header     running header text, or { left, center, right }; {title}, {date}, {url}
   *              and {author} are replaced
   *   footer     running footer text, or { left, center, right }
   *   pageNumbers  prints page numbers on every page; Chrome ignores the @page margin
   *                boxes, so the print document also lays the content out into pages
   *   pageNumberFormat  page number template with {page}, {pages} and {total}
   *   pageNumberStart   first page number; default 1
   *   firstPage  { header, footer, pageNumbers } overrides for page 1
   *   evenPage   { header, footer, pageNumbers } overrides for even pages
   *   author     PDF author metadata; {author} is also a header/footer token
   *   title      prints the document title in the page header when no header is set
   */
  P._printConfig = function () {
    var cfg = this.options.print === true ? {} : (this.options.print || {});
    var margin = cfg.margin === undefined ? '18mm' : cfg.margin;
    if (margin && typeof margin === 'object') {
      margin = [margin.top || '18mm', margin.right || '18mm', margin.bottom || '18mm', margin.left || '18mm'].join(' ');
    }
    function copySlots(value) {
      if (value === undefined) return '';
      if (value && typeof value === 'object') {
        return { left: value.left == null ? '' : String(value.left),
          center: value.center == null ? '' : String(value.center),
          right: value.right == null ? '' : String(value.right) };
      }
      return value == null ? '' : String(value);
    }
    function copyOverride(value) {
      if (!value || typeof value !== 'object') return null;
      var out = {};
      if (Object.prototype.hasOwnProperty.call(value, 'header')) out.header = copySlots(value.header);
      if (Object.prototype.hasOwnProperty.call(value, 'footer')) out.footer = copySlots(value.footer);
      if (Object.prototype.hasOwnProperty.call(value, 'pageNumbers')) out.pageNumbers = value.pageNumbers !== false;
      return out;
    }
    var start = parseInt(cfg.pageNumberStart, 10);
    if (!isFinite(start) || start < 1) start = 1;
    return {
      pageSize: cfg.pageSize || 'auto',
      margin: margin || '18mm',
      header: copySlots(cfg.header),
      footer: copySlots(cfg.footer),
      pageNumbers: cfg.pageNumbers !== false,
      title: cfg.title !== false,
      pageNumberFormat: cfg.pageNumberFormat === undefined ? 'Page {page} of {pages}' : String(cfg.pageNumberFormat),
      pageNumberStart: start,
      firstPage: copyOverride(cfg.firstPage),
      evenPage: copyOverride(cfg.evenPage),
      author: cfg.author == null ? '' : String(cfg.author)
    };
  };

  /** Fills {title}, {date}, {url}, {author} and {page} in running header/footer text. */
  P._printTokens = function (text, cfg) {
    var title = this.options.title || this.options.id || document.title || 'AuroraDocs';
    var date = '';
    try { date = new Date().toLocaleDateString(this.options.lang || undefined); } catch (e) { date = new Date().toDateString(); }
    var url = '';
    try { url = location.href; } catch (e) { url = ''; }
    var author = (cfg && cfg.author) || '';
    return String(text)
      .replace(/\{title\}/g, title)
      .replace(/\{date\}/g, date)
      .replace(/\{url\}/g, url)
      .replace(/\{author\}/g, author)
      .replace(/\{page\}/g, '');
  };

  /* ---------- block operations ---------- */

  /** Inserts a page break at the caret. It prints (and exports to .docx) as a page break. */
  P.insertPageBreak = function () {
    this._pushHistory();
    var block = this._selectedBlocks()[0];
    var hr = document.createElement('hr');
    hr.className = 'page-break';
    hr.setAttribute('aria-label', this.t('pageBreak') || 'Page break');
    var p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      hr.parentNode.insertBefore(p, hr.nextSibling);
    } else {
      this.editable.appendChild(hr);
      this.editable.appendChild(p);
    }
    this._placeCaret(p);
    this.afterEdit();
  };

  P.insertHorizontalRule = function () {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    var hr = document.createElement('hr');
    var block = this._selectedBlocks()[0];
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      var p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      hr.parentNode.insertBefore(p, hr.nextSibling);
      this._placeCaret(p);
    } else {
      this.editable.appendChild(hr);
    }
    this.afterEdit();
  };

  /** Toggles a <pre> block. Lines inside a code block keep their line breaks. */
  P.toggleCodeBlock = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    var isPre = blocks.length && blocks.every(function (b) { return b.nodeName === 'PRE'; });
    var ed = this.editable;
    if (isPre) {
      blocks.forEach(function (b) {
        var p = document.createElement('p');
        p.textContent = b.textContent;
        b.parentNode.replaceChild(p, b);
        selectNode(p);
      });
    } else {
      blocks.forEach(function (b) {
        if (b.nodeName === 'PRE' || b.parentNode === ed && b.nodeName === 'LI') return;
        var pre = document.createElement('pre');
        pre.textContent = b.textContent;
        b.parentNode.replaceChild(pre, b);
        selectNode(pre);
      });
    }
    this.afterEdit();
  };

  /** Toggles a blockquote around the selected blocks. */
  P.toggleBlockQuote = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    // A quote is a blockquote that wraps the selected paragraphs, so look up the enclosing one too.
    var quotes = [];
    blocks.forEach(function (b) {
      var q = b.nodeName === 'BLOCKQUOTE' ? b : enclosing(b, 'BLOCKQUOTE', this.editable);
      if (q && quotes.indexOf(q) < 0) quotes.push(q);
    }, this);
    var isQuote = blocks.length && quotes.length && blocks.every(function (b) {
      return b.nodeName === 'BLOCKQUOTE' || enclosing(b, 'BLOCKQUOTE', this.editable);
    }, this);
    if (isQuote) {
      quotes.forEach(function (q) {
        var parent = q.parentNode;
        while (q.firstChild) parent.insertBefore(q.firstChild, q);
        parent.removeChild(q);
      });
    } else {
      var first = blocks[0];
      if (!first) return;
      var bq = document.createElement('blockquote');
      first.parentNode.insertBefore(bq, first);
      blocks.forEach(function (b) { bq.appendChild(b); });
      selectNode(bq);
    }
    this.afterEdit();
  };

  /* ---------- editor modes ---------- */

  // A transformed, filtered or contained ancestor becomes the containing block for a fixed
  // descendant, so `position: fixed` would cover that ancestor instead of the viewport and its
  // overflow would clip the editor. Fullscreen moves the root out to <body> when that is the case.
  function fixedContainingBlock(el) {
    var doc = el.ownerDocument || document;
    var view = doc.defaultView;
    if (!view) return null;
    for (var node = el.parentElement; node && node !== doc.documentElement; node = node.parentElement) {
      var cs = view.getComputedStyle(node);
      if (!cs) continue;
      if ((cs.transform && cs.transform !== 'none')
        || (cs.translate && cs.translate !== 'none')
        || (cs.rotate && cs.rotate !== 'none')
        || (cs.scale && cs.scale !== 'none')
        || (cs.perspective && cs.perspective !== 'none')
        || (cs.filter && cs.filter !== 'none')
        || (cs.backdropFilter && cs.backdropFilter !== 'none')
        || (cs.containerType && cs.containerType !== 'normal')
        || (cs.contentVisibility && cs.contentVisibility !== 'visible')
        || /(paint|layout|strict|content)/.test(cs.contain || '')
        || /(transform|perspective|filter|contain)/.test(cs.willChange || '')) return node;
    }
    return null;
  }

  // The properties an ancestor selector can change on the root or its chrome. The snapshot is taken
  // while the root is still in place and diffed after the move, so only values the move actually
  // changed are written back; layout the fullscreen class owns (position, inset, width, height) is
  // deliberately absent.
  var FULLSCREEN_STYLE_PROPS = [
    'color', 'background-color', 'background-image', 'background-position', 'background-size', 'background-repeat',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'box-shadow', 'outline-color', 'outline-width', 'outline-style',
    'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'line-height',
    'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-decoration-line',
    'text-decoration-color', 'text-indent', 'white-space', 'direction', 'writing-mode',
    'opacity', 'visibility', 'fill', 'stroke', 'caret-color', 'accent-color',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'display', 'gap', 'row-gap', 'column-gap', 'flex-direction', 'flex-wrap',
    'align-items', 'align-content', 'justify-content', 'grid-template-columns', 'grid-template-rows',
    'min-width', 'max-width', 'min-height', 'max-height'
  ];

  function styleValues(el) {
    var view = (el.ownerDocument || document).defaultView;
    var cs = view && view.getComputedStyle(el);
    if (!cs) return null;
    var values = {};
    for (var i = 0; i < FULLSCREEN_STYLE_PROPS.length; i++) {
      values[FULLSCREEN_STYLE_PROPS[i]] = cs.getPropertyValue(FULLSCREEN_STYLE_PROPS[i]);
    }
    return values;
  }

  /** A snapshot of the values a reparent can change, for the root and everything inside it. */
  function snapshotFullscreenStyles(root) {
    var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    var snap = [];
    for (var i = 0; i < nodes.length; i++) {
      var values = styleValues(nodes[i]);
      if (values) snap.push({ node: nodes[i], values: values });
    }
    // A rule scoped by an ancestor can define a custom property on the root itself (e.g.
    // `#cms .aurora { --brand: … }`); the wrapper carries inherited properties, but a property
    // defined on the root has to come back inline. Descendants inherit it from the root again.
    var view = (root.ownerDocument || document).defaultView;
    var cs = view && view.getComputedStyle(root);
    if (cs && snap[0]) {
      var custom = {};
      for (var j = 0; j < cs.length; j++) {
        var name = cs[j];
        if (name.slice(0, 2) === '--') custom[name] = cs.getPropertyValue(name);
      }
      snap[0].custom = custom;
    }
    return snap;
  }

  /** Re-applies only the values the move changed, remembering what to remove on exit. */
  function applyFullscreenStyles(snap) {
    var changes = [];
    for (var i = 0; i < snap.length; i++) {
      var entry = snap[i], node = entry.node;
      var view = (node.ownerDocument || document).defaultView;
      var cs = view && view.getComputedStyle(node);
      if (!cs) continue;
      var values = entry.values;
      for (var prop in values) {
        if (!Object.prototype.hasOwnProperty.call(values, prop)) continue;
        var wanted = values[prop];
        if (!wanted || cs.getPropertyValue(prop) === wanted) continue;
        changes.push({
          node: node, prop: prop,
          value: node.style.getPropertyValue(prop), priority: node.style.getPropertyPriority(prop)
        });
        node.style.setProperty(prop, wanted, 'important');
      }
      if (entry.custom) {
        for (var name in entry.custom) {
          if (!Object.prototype.hasOwnProperty.call(entry.custom, name)) continue;
          var customValue = entry.custom[name];
          if (!customValue || cs.getPropertyValue(name) === customValue) continue;
          changes.push({
            node: node, prop: name,
            value: node.style.getPropertyValue(name), priority: node.style.getPropertyPriority(name)
          });
          node.style.setProperty(name, customValue);
        }
      }
    }
    return changes;
  }

  function restoreFullscreenStyles(changes) {
    for (var i = changes.length - 1; i >= 0; i--) {
      var change = changes[i];
      if (change.value) change.node.style.setProperty(change.prop, change.value, change.priority);
      else change.node.style.removeProperty(change.prop);
    }
  }

  /** Custom properties are inherited from ancestors; a display:contents host keeps them without a box. */
  function copyAncestorStyleContext(el, host) {
    var doc = el.ownerDocument || document;
    var view = doc.defaultView;
    if (!view) return;
    var chain = [];
    for (var p = el.parentElement; p && p !== doc.documentElement; p = p.parentElement) chain.unshift(p);
    for (var i = 0; i < chain.length; i++) {
      var cs = view.getComputedStyle(chain[i]);
      for (var j = 0; j < cs.length; j++) {
        var name = cs[j];
        if (name.slice(0, 2) === '--') host.style.setProperty(name, cs.getPropertyValue(name));
      }
    }
  }

  /** Moves the root to <body> for the duration of fullscreen, then puts it back. */
  P._breakOutFullscreen = function (on) {
    var doc = this.root.ownerDocument || document;
    if (on) {
      if (this.root.parentNode === doc.body || !fixedContainingBlock(this.root)) return;
      var active = doc.activeElement;
      this._fullscreenHome = { parent: this.root.parentNode, next: this.root.nextSibling };
      this._fullscreenStyle = snapshotFullscreenStyles(this.root);
      var host = doc.createElement('div');
      host.className = 'aurora-fullscreen-host';
      host.style.cssText = 'display:contents';
      copyAncestorStyleContext(this.root, host);
      doc.body.appendChild(host);
      host.appendChild(this.root);
      this._fullscreenHost = host;
      this._fullscreenStyleChanges = applyFullscreenStyles(this._fullscreenStyle);
      // Moving a focused node can drop focus; put it back on whatever the reader was using.
      if (active && this.root.contains(active) && typeof active.focus === 'function') {
        try { active.focus({ preventScroll: true }); } catch (e) { active.focus(); }
      }
      return;
    }
    var home = this._fullscreenHome;
    this._fullscreenHome = null;
    if (home) {
      if (home.parent && home.parent.isConnected) {
        home.parent.insertBefore(this.root, home.next && home.next.parentNode === home.parent ? home.next : null);
      } else {
        doc.body.appendChild(this.root);
      }
    }
    if (this._fullscreenHost && this._fullscreenHost.parentNode) this._fullscreenHost.parentNode.removeChild(this._fullscreenHost);
    this._fullscreenHost = null;
    // Back among its ancestors first, so removing the inline copies cannot flash the unstyled state.
    if (this._fullscreenStyleChanges) restoreFullscreenStyles(this._fullscreenStyleChanges);
    this._fullscreenStyle = null;
    this._fullscreenStyleChanges = null;
  };

  // The class rule is the fallback; the same layout is also written inline with !important, because
  // a host page rule such as `#app .aurora { position: relative !important }` outranks every
  // stylesheet selector. An inline important value wins over that, and it is removed on exit.
  function fullscreenLayout() {
    var view = (typeof window !== 'undefined' && window) || {};
    var dvh = view.CSS && view.CSS.supports && view.CSS.supports('height', '100dvh');
    return [
      ['position', 'fixed'], ['inset', '0'], ['z-index', '10000'],
      ['width', '100%'], ['height', dvh ? '100dvh' : '100%'], ['max-width', 'none'],
      ['border-radius', '0'], ['margin', '0'], ['display', 'flex'],
      ['flex-direction', 'column'], ['overscroll-behavior', 'contain']
    ];
  }

  P._applyFullscreenLayout = function () {
    if (this._fullscreenLayout) return;
    var layout = fullscreenLayout(), saved = [];
    for (var i = 0; i < layout.length; i++) {
      var prop = layout[i][0];
      saved.push({
        prop: prop,
        value: this.root.style.getPropertyValue(prop),
        priority: this.root.style.getPropertyPriority(prop)
      });
      this.root.style.setProperty(prop, layout[i][1], 'important');
    }
    this._fullscreenLayout = saved;
  };

  P._clearFullscreenLayout = function () {
    var saved = this._fullscreenLayout;
    if (!saved) return;
    this._fullscreenLayout = null;
    for (var i = saved.length - 1; i >= 0; i--) {
      var item = saved[i];
      if (item.value) this.root.style.setProperty(item.prop, item.value, item.priority);
      else this.root.style.removeProperty(item.prop);
    }
  };

  /**
   * The page behind a fullscreen editor must not scroll: its scrollbar takes width from the mode,
   * and the page moves under a box that already covers it. The two overflow values come back with
   * their priority on exit, so a host's own setup is kept.
   */
  P._lockPageScroll = function (on) {
    if (typeof document === 'undefined' || !document.body) return;
    if (on) {
      if (this._pageScrollSaved) return;
      this._pageScrollSaved = [document.documentElement, document.body].map(function (node) {
        return {
          node: node,
          value: node.style.getPropertyValue('overflow'),
          priority: node.style.getPropertyPriority('overflow')
        };
      });
      this._pageScrollSaved.forEach(function (item) {
        item.node.style.setProperty('overflow', 'hidden', 'important');
      });
      return;
    }
    var saved = this._pageScrollSaved;
    if (!saved) return;
    this._pageScrollSaved = null;
    saved.forEach(function (item) {
      if (item.value) item.node.style.setProperty('overflow', item.value, item.priority);
      else item.node.style.removeProperty('overflow');
    });
  };

  P.toggleFullscreen = function () {
    var on = !this._fullscreen;
    this._fullscreen = on;
    // Take the inline layout off first, so the move home and the style restore see the page's own
    // inline values and not the ones this mode wrote.
    if (!on) {
      this._clearFullscreenLayout();
      this._lockPageScroll(false);
      this._breakOutFullscreen(false);
    }
    this.root.classList.toggle('aurora-fullscreen', on);
    if (on) {
      this._breakOutFullscreen(true);
      this._applyFullscreenLayout();
      this._lockPageScroll(true);
    }
    this._setFullscreenToolbar(on);
    this._fullscreenPrintHook(on);
    this.emit('fullscreen', { on: on });
    this._updateState && this._updateState();
  };

  /** True when the visible area is a phone's: a narrow window, or a short one in landscape. */
  P._fsNarrow = function () {
    if (typeof window === 'undefined') return false;
    var vv = window.visualViewport;
    var w = vv && vv.width ? vv.width : window.innerWidth;
    var h = vv && vv.height ? vv.height : window.innerHeight;
    return w <= 560 || h <= 420;
  };

  /** Opens the folded bar. The keyboard path moves the focus to the first command. */
  P._fsShowBar = function (focusFirst) {
    var tb = this.toolbar;
    if (!tb) return;
    var ed = this.editable;
    var top = ed ? ed.scrollTop : 0;
    tb.classList.add('aurora-tb-show');
    var grip = tb.querySelector('.aurora-fs-grip');
    if (grip) grip.setAttribute('aria-expanded', 'true');
    // The bar hides its overflow commands only while this mode is on, so it is laid out again now
    // that its own rule applies; that is what turns the open bar into one row with More.
    if (typeof this._layoutFlatToolbar === 'function') this._layoutFlatToolbar();
    if (focusFirst) {
      var first = tb.querySelector('.aurora-btn:not([disabled])');
      if (first) first.focus({ preventScroll: true });
    }
    // The bar grows above the text, which moves the page under the caret: put it back.
    var restore = function () { if (ed) ed.scrollTop = top; };
    restore();
    (window.requestAnimationFrame || function (fn) { setTimeout(fn, 0); })(restore);
  };

  /**
   * Folds the bar back to the grip, where a focus cannot open it by itself. Folding shortens the bar
   * above the text, so the scroll position and the selection come back exactly where they were.
   */
  P._fsFoldBar = function (focusGrip) {
    var tb = this.toolbar;
    if (!tb) return;
    var ed = this.editable;
    var top = ed ? ed.scrollTop : 0, left = ed ? ed.scrollLeft : 0;
    var range = !focusGrip && this._currentRange ? this._currentRange() : null;
    if (range) range = range.cloneRange();
    tb.classList.remove('aurora-tb-show');
    var grip = tb.querySelector('.aurora-fs-grip');
    if (grip) {
      grip.setAttribute('aria-expanded', 'false');
      if (focusGrip) grip.focus({ preventScroll: true });
    }
    var restore = function () {
      if (!ed) return;
      ed.scrollTop = top;
      ed.scrollLeft = left;
      if (range) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    };
    restore();
    (window.requestAnimationFrame || function (fn) { setTimeout(fn, 0); })(restore);
  };

  /** A command chosen from the folded bar folds it again, so the text keeps the room. */
  P._fsAfterCommand = function (cmd) {
    var tb = this.toolbar;
    if (!tb || !this._fsToolbarFolded) return;
    if (!cmd || cmd.name === 'fullscreen') return;
    // A panel is anchored to its button, so its command keeps the bar open until the panel closes.
    if (cmd.type === 'popover' || typeof cmd.popover === 'function') return;
    if (!tb.classList.contains('aurora-tb-show')) return;
    this._fsFoldBar(false);
  };

  /** Alt+F10 puts the keyboard on the toolbar, as a desktop program does. */
  P._fsToolbarKey = function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.key !== 'F10') return;
    var tb = this.toolbar;
    if (!tb) return;
    e.preventDefault();
    if (this._fsToolbarFolded) { this._fsShowBar(true); return; }
    var first = tb.querySelector('.aurora-btn:not([disabled]), .aurora-fs-grip');
    if (first) first.focus({ preventScroll: true });
  };

  /**
   * The grip is a button, so a reader without a pointer has a focus stop and a way to open the
   * bar. It is rebuilt with the toolbar, because a render clears the bar.
   */
  P._appendFoldGrip = function () {
    var self = this, tb = this.toolbar;
    if (!tb || !this._fsToolbarFolded) return;
    var grip = tb.querySelector('.aurora-fs-grip');
    if (!grip) {
      grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'aurora-fs-grip';
      grip.setAttribute('aria-label', this.t('showToolbar'));
      grip.setAttribute('aria-expanded', 'false');
      grip.addEventListener('click', function () { self._fsShowBar(true); });
      tb.insertBefore(grip, tb.firstChild);
    }
    // A phone folds the bar, so the command that leaves the mode must stay in reach even when the
    // bar is shut. It sits in the corner beside the grip and works in both states.
    var exit = tb.querySelector('.aurora-fs-exit');
    if (!exit) {
      exit = document.createElement('button');
      exit.type = 'button';
      exit.className = 'aurora-fs-exit';
      exit.setAttribute('aria-label', this.t('exitFullscreen'));
      exit.textContent = '\u00d7';
      exit.addEventListener('mousedown', function (e) { e.preventDefault(); });
      exit.addEventListener('click', function () {
        if (self._fullscreen) self.toggleFullscreen();
        if (self.editable) self.editable.focus({ preventScroll: true });
      });
      tb.appendChild(exit);
    }
    if (!this._fsGripKey) {
      this._fsGripKey = function (e) {
        if (e.key !== 'Escape' || !tb.classList.contains('aurora-tb-show')) return;
        e.preventDefault();
        e.stopPropagation();
        self._fsFoldBar(true);
      };
      tb.addEventListener('keydown', this._fsGripKey);
    }
    grip.setAttribute('aria-expanded', String(tb.classList.contains('aurora-tb-show')));
  };

  // A phone has no room for a row of buttons above the text, so fullscreen there folds the toolbar
  // to a short grip. A touch opens it, a second touch on the text folds it, Enter on the grip opens
  // it for the keyboard, and a window that is widened again brings the whole bar back, because the
  // fold is checked on every resize. The check reads the visible area, so a keyboard that covers
  // half the screen, or a phone held sideways, folds the bar too.
  P._setFullscreenToolbar = function (on, resized) {
    var self = this, tb = this.toolbar;
    if (!tb) return;
    var fold = !!(on && this._fsNarrow() && !this.options.autoHideToolbar);
    this.root.classList.toggle('aurora-fs-compact', fold);
    if (on && !this._fsResize) {
      this._fsResize = function () { self._setFullscreenToolbar(true, true); };
      window.addEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', this._fsResize);
    }
    if (on && !this._fsKey) {
      this._fsKey = function (e) { self._fsToolbarKey(e); };
      document.addEventListener('keydown', this._fsKey, true);
    }
    if (!on && this._fsResize) {
      window.removeEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._fsResize);
      this._fsResize = null;
    }
    if (!on && this._fsKey) {
      document.removeEventListener('keydown', this._fsKey, true);
      this._fsKey = null;
    }
    if (fold === !!this._fsToolbarFolded) return;
    this._fsToolbarFolded = fold;
    if (fold) {
      this._setupAutoHide();
      // The bar stays folded until a pointer on the text or the grip opens it. One pointer event
      // covers mouse, touch and pen, so a tap cannot toggle the bar twice.
      if (!this._fsWake) {
        this._fsWake = function (e) {
          if (e.target.closest && e.target.closest('.aurora-fs-grip')) return;
          if (tb.contains(e.target)) return;
          if (tb.classList.contains('aurora-tb-show')) self._fsFoldBar(false);
          else self._fsShowBar(false);
        };
        this.main.addEventListener('pointerdown', this._fsWake, true);
      }
      if (!resized) tb.classList.remove('aurora-tb-show');
      this._appendFoldGrip();
    } else {
      this._teardownAutoHide();
      if (this._fsWake) {
        this.main.removeEventListener('pointerdown', this._fsWake, true);
        this._fsWake = null;
      }
      var grip = tb.querySelector('.aurora-fs-grip');
      if (grip && grip.parentNode) grip.parentNode.removeChild(grip);
      var exit = tb.querySelector('.aurora-fs-exit');
      if (exit && exit.parentNode) exit.parentNode.removeChild(exit);
      if (this._fsGripKey) {
        tb.removeEventListener('keydown', this._fsGripKey);
        this._fsGripKey = null;
      }
    }
  };

  /**
   * A browser print of the page while the editor fills the window would print one viewport-tall box
   * instead of the document. The editor leaves fullscreen for the print and comes back after it.
   * The listeners last for one fullscreen pass, so nothing is left on the page when the mode ends.
   */
  P._fullscreenPrintHook = function (on) {
    var self = this;
    var want = !!(on || this._fsPrintResume);
    if (want && !this._onBeforePrint) {
      this._onBeforePrint = function () {
        if (!self._fullscreen) return;
        self._fsPrintResume = true;
        self.toggleFullscreen();
      };
      this._onAfterPrint = function () {
        if (!self._fsPrintResume) return;
        self._fsPrintResume = false;
        self.toggleFullscreen();
      };
      window.addEventListener('beforeprint', this._onBeforePrint);
      window.addEventListener('afterprint', this._onAfterPrint);
      return;
    }
    if (!want && this._onBeforePrint) {
      window.removeEventListener('beforeprint', this._onBeforePrint);
      window.removeEventListener('afterprint', this._onAfterPrint);
      this._onBeforePrint = null;
      this._onAfterPrint = null;
    }
  };

  /**
   * The lock is a view-only state for publishing: no editing, no toolbar, and a context menu with
   * only print and fullscreen. Unlike Read-only it cannot be undone from the page; the caller
   * unlocks it with setLocked(false). Print and fullscreen stay available while locked.
   */
  P.isLocked = function () { return !!this._locked; };

  P.setLocked = function (on) {
    this._locked = !!on;
    var locked = this._locked;
    this.root.classList.toggle('aurora-locked', locked);
    this.editable.setAttribute('contenteditable', locked ? 'false' : 'true');
    // The toolbar is hidden and stays hidden: auto-hide and the pin cannot show it while locked.
    // The pin is removed too, so a locked editor has no control for opening the toolbar.
    if (this.toolbar) {
      this.toolbar.hidden = locked;
      this.toolbar.setAttribute('aria-hidden', locked ? 'true' : 'false');
      if (locked) this.toolbar.classList.remove('aurora-tb-show', 'aurora-tb-pinned');
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (locked && pin) pin.parentNode.removeChild(pin);
      if (!locked && this.options.autoHideToolbar && !this.toolbar.querySelector('.aurora-tb-pin')) {
        if (typeof this._appendAutoHidePin === 'function') this._appendAutoHidePin();
      }
    }
    this.emit('locked', { on: locked });
    if (typeof this._updateState === 'function') this._updateState();
  };

  P.isReadOnly = function () { return !!this._readOnly; };

  P.setReadOnly = function (on) {
    // A locked editor stays locked: read-only cannot release it, and releasing read-only does not unlock it.
    if (this._locked) return;
    this._readOnly = !!on;
    this.editable.setAttribute('contenteditable', on ? 'false' : 'true');
    this.root.classList.toggle('aurora-readonly', !!on);
    if (this._updateToolbarMode) this._updateToolbarMode();
    this.emit('readonly', { on: !!on });
    this._updateState && this._updateState();
  };

  /**
   * Lays the print document into page boxes with the header, footer and "Page N of M" on each
   * page. The editor calls it with the preview or print window, so the print document has no inline
   * script and works under the documented Content Security Policy. It builds fresh nodes from a
   * saved copy of the content on each pass, so it runs at once, again on load and before print.
   */
  function printPaginate(win, cfg) {
    if (!cfg || !win || !win.document) return;
    var document = win.document;
    var window = win;
    // The CSS named page sizes.
    var SIZES = {
      a3: ['297mm', '420mm'], a4: ['210mm', '297mm'], a5: ['148mm', '210mm'],
      b4: ['250mm', '353mm'], b5: ['176mm', '250mm'], 'jis-b4': ['257mm', '364mm'],
      'jis-b5': ['182mm', '257mm'], letter: ['215.9mm', '279.4mm'],
      legal: ['215.9mm', '355.6mm'], ledger: ['11in', '17in']
    };
    var rawSize = String(cfg.pageSize || 'auto').trim().toLowerCase();
    var landscape = /\blandscape\b/.test(rawSize);
    var sizeKey = rawSize.replace(/\b(portrait|landscape)\b/g, '').trim();
    var pair = SIZES[sizeKey];
    if (!pair) {
      var parts = sizeKey.split(/\s+/);
      if (parts.length === 2 && /^\d*\.?\d+(mm|cm|in|pt|px)$/.test(parts[0])
        && /^\d*\.?\d+(mm|cm|in|pt|px)$/.test(parts[1])) pair = parts;
    }
    // Browsers do not expose their default paper size, so 'auto' and any unknown name use A4.
    if (!pair) pair = SIZES.a4;
    if (landscape) pair = [pair[1], pair[0]];
    var pageNumbersOn = cfg.pageNumbers !== false;
    var pageFormat = cfg.pageNumberFormat;
    var pageStart = cfg.pageNumberStart;
    var firstCfg = cfg.firstPage && typeof cfg.firstPage === 'object' ? cfg.firstPage : null;
    var evenCfg = cfg.evenPage && typeof cfg.evenPage === 'object' ? cfg.evenPage : null;
    var graphemeSegmenter = null;
    try {
      var Segmenter = win.Intl && win.Intl.Segmenter;
      if (Segmenter) graphemeSegmenter = new Segmenter(undefined, { granularity: 'grapheme' });
    } catch (e) { graphemeSegmenter = null; }

    var content = document.getElementById('print-content');
    if (!content) return;
    // Keep the nodes and clone them on each pass. Reparsing an HTML string would need a
    // TrustedHTML policy in the fresh print window, where the editor's policy does not exist.
    var sourceNodes = Array.prototype.slice.call(content.childNodes);
    var sourceLength = content.textContent.length;
    var oldRunning = document.querySelectorAll('body > .running');
    var i;
    for (i = 0; i < oldRunning.length; i++) oldRunning[i].parentNode.removeChild(oldRunning[i]);
    content.parentNode.removeChild(content);
    var rule = document.createElement('style');
    rule.id = 'print-page-rule';
    rule.textContent = '@page{size:' + pair[0] + ' ' + pair[1] + ';margin:0}';
    document.head.appendChild(rule);

    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;box-sizing:border-box;width:'
      + pair[0] + ';height:' + pair[1] + ';padding:' + cfg.margin;
    document.body.appendChild(probe);
    var box = probe.getBoundingClientRect();
    var probeStyle = window.getComputedStyle(probe);
    var pageW = box.width;
    var innerH = box.height - (parseFloat(probeStyle.paddingTop) || 0)
      - (parseFloat(probeStyle.paddingBottom) || 0);
    probe.parentNode.removeChild(probe);

    var wrap = null;
    var pages = [];
    var current = null;
    var bodyH = 0;

    // The screen preview scales every page to the window width; print keeps the real paper size.
    function fitPage() {
      if (!pageW) return;
      var avail = Math.max(1, (win.innerWidth || pageW) - 24);
      var scale = Math.min(1, avail / pageW);
      var root = document.documentElement;
      if (root && root.style) root.style.setProperty('--print-fit', String(Math.round(scale * 1000) / 1000));
    }

    function fillSlots(el, spec) {
      el.textContent = '';
      el.className = el.className.replace(/\s*has-slots\b/g, '');
      if (spec === undefined || spec === null) return;
      if (typeof spec !== 'object') { el.textContent = String(spec); return; }
      var cols = ['left', 'center', 'right'], any = false;
      for (var s = 0; s < 3; s++) {
        if (spec[cols[s]] != null && String(spec[cols[s]])) any = true;
      }
      if (!any) return;
      el.className += ' has-slots';
      for (var t = 0; t < 3; t++) {
        var span = document.createElement('span');
        span.className = 'print-slot print-slot-' + cols[t];
        span.textContent = spec[cols[t]] == null ? '' : String(spec[cols[t]]);
        el.appendChild(span);
      }
    }
    function pageOverride(index) {
      if (index === 0 && firstCfg) return firstCfg;
      if (evenCfg && index % 2 === 1) return evenCfg;
      return null;
    }
    function pageSlot(index, which) {
      var ov = pageOverride(index);
      if (ov && Object.prototype.hasOwnProperty.call(ov, which) && ov[which] !== undefined) return ov[which];
      return cfg[which] || '';
    }
    function showsPageNumber(index) {
      var ov = pageOverride(index);
      if (ov && Object.prototype.hasOwnProperty.call(ov, 'pageNumbers') && ov.pageNumbers !== undefined) return ov.pageNumbers !== false;
      return pageNumbersOn;
    }
    function pageLabel(index, total) {
      var n = pageStart + index;
      var last = pageStart + total - 1;
      return pageFormat.replace(/\{page\}/g, String(n)).replace(/\{pages\}|\{total\}/g, String(last));
    }
    function buildPage() {
      var index = pages.length;
      var page = document.createElement('div');
      page.className = 'print-page';
      page.setAttribute('role', 'group');
      page.style.width = pair[0];
      page.style.height = pair[1];
      page.style.padding = cfg.margin;
      var top = document.createElement('div');
      top.className = 'running running-top';
      top.setAttribute('aria-hidden', 'true');
      fillSlots(top, pageSlot(index, 'header'));
      var body = document.createElement('div');
      body.className = 'print-page-body';
      body.style.height = bodyH + 'px';
      var foot = document.createElement('div');
      foot.className = 'print-page-footer';
      var bottom = document.createElement('div');
      bottom.className = 'running running-bottom';
      bottom.setAttribute('aria-hidden', 'true');
      fillSlots(bottom, pageSlot(index, 'footer'));
      var number = document.createElement('div');
      number.className = 'print-page-number';
      number.textContent = '';
      foot.appendChild(bottom);
      foot.appendChild(number);
      page.appendChild(top);
      page.appendChild(body);
      page.appendChild(foot);
      return { el: page, body: body, top: top, foot: foot, bottom: bottom, number: number };
    }
    function fits() { return current.body.scrollHeight <= bodyH + 1; }
    function hasContent() { return current.body.childNodes.length > 0; }
    function newPage() {
      current = buildPage();
      wrap.appendChild(current.el);
      pages.push(current);
    }
    function isBreak(node) {
      return !!(node && node.nodeType === 1 && node.classList && node.classList.contains('page-break'));
    }
    var BLOCKS = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|THEAD|TBODY|TFOOT|TR|BLOCKQUOTE|FIGURE|SECTION|ARTICLE|PRE|DL|DT|DD)$/;
    function hasBlockChildren(el) {
      for (var k = 0; k < el.children.length; k++) {
        if (BLOCKS.test(el.children[k].tagName)) return true;
      }
      return false;
    }
    function bodyAppend(node) { current.body.appendChild(node); }
    function pieceFits(piece, append) {
      append = append || bodyAppend;
      append(piece);
      var ok = fits();
      if (piece.parentNode) piece.parentNode.removeChild(piece);
      return ok;
    }
    function hasClass(el, cls) {
      return !!(el && el.classList && el.classList.contains(cls));
    }
    var BREAK_STYLE = {
      before: /(?:^|;)\s*(?:break|page-break)-before\s*:\s*(?:page|always)/i,
      after: /(?:^|;)\s*(?:break|page-break)-after\s*:\s*(?:page|always)/i
    };
    function explicitBreak(el, side) {
      if (!el || el.nodeType !== 1) return false;
      if (hasClass(el, 'page-break-' + side) || hasClass(el, side === 'before' ? 'break-before' : 'break-after')) return true;
      var dp = el.getAttribute('data-page-break');
      if (dp === side || dp === 'both') return true;
      var style = el.getAttribute('style') || '';
      return BREAK_STYLE[side].test(style);
    }
    function keepWithNext(el) {
      if (!el || el.nodeType !== 1) return false;
      if (/^H[1-6]$/.test(el.tagName) || hasClass(el, 'keep-with-next')) return true;
      var style = el.getAttribute('style') || '';
      return /(?:break-after|page-break-after)\s*:\s*avoid/i.test(style);
    }
    function nextContent(nodes, start) {
      for (var n = start + 1; n < nodes.length; n++) {
        var node = nodes[n];
        if (node.nodeType === 3 && !/\S/.test(node.nodeValue)) continue;
        if (isBreak(node)) return null;
        return node;
      }
      return null;
    }
    function shrinkMedia(root, maxH) {
      if (!root || root.nodeType !== 1) return;
      var media = [];
      if (/^(IMG|SVG|VIDEO|CANVAS)$/.test(root.tagName)) media.push(root);
      if (root.querySelectorAll) {
        var found = root.querySelectorAll('img,svg,video,canvas');
        for (var m = 0; m < found.length; m++) media.push(found[m]);
      }
      if (!media.length) return;
      var rootH = root.getBoundingClientRect ? root.getBoundingClientRect().height : 0;
      for (var i = 0; i < media.length; i++) {
        var item = media[i];
        var avail;
        if (maxH) avail = maxH;
        else {
          var itemH = item.getBoundingClientRect ? item.getBoundingClientRect().height : 0;
          var otherH = Math.max(0, rootH - itemH);
          avail = Math.max(24, bodyH - otherH - 4);
        }
        item.style.maxHeight = avail + 'px';
        item.style.height = 'auto';
        item.style.maxWidth = '100%';
        item.style.width = 'auto';
      }
      if (!maxH) {
        var guard = 0;
        while (guard++ < 10 && !fits()) {
          var over = current.body.scrollHeight - current.body.clientHeight;
          if (over <= 0) break;
          var reduced = false;
          for (var n = 0; n < media.length; n++) {
            var cur = parseFloat(media[n].style.maxHeight);
            var nextH = Math.max(24, (isNaN(cur) ? bodyH : cur) - over - 8);
            if (isNaN(cur) || nextH < cur) {
              media[n].style.maxHeight = nextH + 'px';
              reduced = true;
            }
          }
          if (!reduced) break;
        }
      }
    }
    function hideMarker(node) {
      if (!node || node.tagName !== 'LI') return node;
      var style = node.getAttribute('style') || '';
      if (!/list-style/i.test(style)) node.setAttribute('style', (style ? style.replace(/;\s*$/, '') + ';' : '') + 'list-style:none');
      return node;
    }
    function graphemeEnds(text, start, end, out) {
      var sub = text.slice(start, end);
      if (graphemeSegmenter && typeof Symbol !== 'undefined' && Symbol.iterator) {
        try {
          var it = graphemeSegmenter.segment(sub)[Symbol.iterator]();
          var step;
          while (!(step = it.next()).done) {
            var idx = step.value.index + step.value.segment.length;
            if (idx > 0 && idx < sub.length) out.push(start + idx);
          }
          return;
        } catch (e) { /* fall back below */ }
      }
      var pos = 0;
      while (pos < sub.length) {
        if (pos > 0) out.push(start + pos);
        var code = sub.charCodeAt(pos);
        pos += (code >= 0xD800 && code <= 0xDBFF && pos + 1 < sub.length) ? 2 : 1;
      }
    }
    function textBoundaries(text) {
      var ends = [];
      if (!text) return ends;
      var re = /\S+/g, match;
      var hasSpace = /\s/.test(text);
      while ((match = re.exec(text))) {
        var start = match.index, end = match.index + match[0].length;
        ends.push(end);
        var word = match[0];
        var cjk = /[\u2e80-\u9fff\uf900-\ufaff\uac00-\ud7af\u3040-\u30ff]/.test(word);
        if (!hasSpace || word.length > 16 || cjk) graphemeEnds(text, start, end, ends);
      }
      if (!ends.length && /\S/.test(text)) ends.push(text.length);
      ends.sort(function (a, b) { return a - b; });
      var unique = [];
      for (var i = 0; i < ends.length; i++) {
        if (ends[i] > 0 && ends[i] <= text.length && (!unique.length || ends[i] !== unique[unique.length - 1])) unique.push(ends[i]);
      }
      if (!unique.length && text.length) unique.push(text.length);
      return unique;
    }
    function preBoundaries(text) {
      var ends = [];
      for (var i = 0; i < text.length; i++) {
        if (text.charAt(i) === '\n') ends.push(i + 1);
      }
      return ends.length ? ends : textBoundaries(text);
    }
    function locate(el, offset) {
      var walker = document.createTreeWalker(el, (window.NodeFilter && window.NodeFilter.SHOW_TEXT) || 4, null, false);
      var pos = 0, node, last = null;
      while ((node = walker.nextNode())) {
        var len = node.nodeValue.length;
        if (offset <= pos + len) return [node, offset - pos];
        pos += len;
        last = node;
      }
      return last ? [last, last.nodeValue.length] : [el, el.childNodes.length];
    }
    function sliceElement(el, start, end) {
      var clone = el.cloneNode(false);
      if (end <= start) return clone;
      var full = el.textContent || '';
      var a = start === 0 ? [el, 0] : locate(el, start);
      var b = end >= full.length ? [el, el.childNodes.length] : locate(el, end);
      var range = document.createRange();
      range.setStart(a[0], a[1]);
      range.setEnd(b[0], b[1]);
      clone.appendChild(range.cloneContents());
      return clone;
    }
    function splitInline(el, append) {
      append = append || bodyAppend;
      var text = el.textContent || '';
      var hasMedia = !!(el.querySelector && el.querySelector('img,svg,video,canvas,table,figure,pre,hr'))
        || /^(IMG|SVG|VIDEO|CANVAS)$/.test(el.tagName);
      if (!/\S/.test(text) || hasMedia) {
        if (el.parentNode) el.parentNode.removeChild(el);
        append(el);
        if (!fits()) shrinkMedia(el);
        return;
      }
      if (el.parentNode) el.parentNode.removeChild(el);
      var remaining = el;
      var usedPage = null;
      var emitted = false;
      var isPre = el.tagName === 'PRE';
      while (remaining && /\S/.test(remaining.textContent || '')) {
        if (pieceFits(remaining, append)) {
          if (el.tagName === 'LI' && emitted) hideMarker(remaining);
          append(remaining);
          return;
        }
        var full = remaining.textContent || '';
        var ends = isPre ? preBoundaries(full) : textBoundaries(full);
        if (!ends.length) { append(remaining); return; }
        var lo = 0, hi = ends.length - 1, best = -1;
        while (lo <= hi) {
          var mid = (lo + hi) >> 1;
          if (pieceFits(sliceElement(remaining, 0, ends[mid]), append)) { best = mid; lo = mid + 1; }
          else hi = mid - 1;
        }
        if (best < 0 && isPre && usedPage !== current) {
          var altEnds = textBoundaries(full);
          if (altEnds.length && altEnds[altEnds.length - 1] !== ends[ends.length - 1]) {
            ends = altEnds; lo = 0; hi = ends.length - 1; best = -1;
            while (lo <= hi) {
              var mid2 = (lo + hi) >> 1;
              if (pieceFits(sliceElement(remaining, 0, ends[mid2]), append)) { best = mid2; lo = mid2 + 1; }
              else hi = mid2 - 1;
            }
          }
        }
        if (best < 0) {
          if (usedPage === current) { newPage(); continue; }
          best = 0;
        }
        var cut = ends[best];
        var piece = sliceElement(remaining, 0, cut);
        if (el.tagName === 'LI' && emitted) hideMarker(piece);
        append(piece);
        emitted = true;
        usedPage = current;
        remaining = sliceElement(remaining, cut, full.length);
        if (/\S/.test(remaining.textContent || '') && !fits()) newPage();
      }
    }
    function splitTable(table, outerAppend) {
      outerAppend = outerAppend || bodyAppend;
      var heads = [], cols = [], rows = [], feet = [];
      var k;
      for (k = 0; k < table.children.length; k++) {
        var part = table.children[k];
        if (part.tagName === 'THEAD') {
          for (var h = 0; h < part.children.length; h++) {
            if (part.children[h].tagName === 'TR') heads.push(part.children[h]);
          }
        } else if (part.tagName === 'TBODY') {
          for (var r = 0; r < part.children.length; r++) {
            if (part.children[r].tagName === 'TR') rows.push(part.children[r]);
          }
        } else if (part.tagName === 'TFOOT') {
          for (var f = 0; f < part.children.length; f++) {
            if (part.children[f].tagName === 'TR') feet.push(part.children[f]);
          }
        } else if (part.tagName === 'TR') {
          rows.push(part);
        } else {
          cols.push(part);
        }
      }
      if (table.parentNode) table.parentNode.removeChild(table);
      var tbody = null;
      var tablePage = null;
      function openTable() {
        var shell = table.cloneNode(false);
        for (var c = 0; c < cols.length; c++) shell.appendChild(cols[c].cloneNode(true));
        if (heads.length) {
          var thead = document.createElement('thead');
          for (var j = 0; j < heads.length; j++) thead.appendChild(heads[j].cloneNode(true));
          shell.appendChild(thead);
        }
        tbody = document.createElement('tbody');
        shell.appendChild(tbody);
        if (feet.length) {
          var tfoot = document.createElement('tfoot');
          for (var q = 0; q < feet.length; q++) tfoot.appendChild(feet[q].cloneNode(true));
          shell.appendChild(tfoot);
        }
        outerAppend(shell);
        tablePage = current;
      }
      function ensureTable() {
        if (!tbody || tablePage !== current) openTable();
        return tbody;
      }
      function appendRow(tr) { ensureTable().appendChild(tr); }
      function splitRow(row) {
        var templates = [];
        var remaining = [];
        for (var ci = 0; ci < row.children.length; ci++) {
          var cell = row.children[ci];
          if (cell.tagName === 'TD' || cell.tagName === 'TH') {
            templates.push(cell.cloneNode(false));
            remaining.push(cell.cloneNode(true));
          }
        }
        if (!templates.length) {
          appendRow(row.cloneNode(true));
          return;
        }
        function hasContent(cell) {
          return !!/\S/.test(cell.textContent || '')
            || !!(cell.querySelector && cell.querySelector('img,svg,video,canvas,table,figure,pre,hr'));
        }
        function anyLeft() {
          for (var z = 0; z < remaining.length; z++) if (hasContent(remaining[z])) return true;
          return false;
        }
        while (anyLeft()) {
          var tr = row.cloneNode(false);
          var j;
          for (j = 0; j < templates.length; j++) {
            var rem = remaining[j];
            var full = rem.textContent || '';
            var pieceCell;
            if (/\S/.test(full)) {
              var firstEnds = textBoundaries(full);
              pieceCell = sliceElement(rem, 0, firstEnds[0]);
            } else if (hasContent(rem)) {
              pieceCell = rem.cloneNode(true);
              remaining[j] = templates[j].cloneNode(false);
            } else {
              pieceCell = templates[j].cloneNode(false);
            }
            tr.appendChild(pieceCell);
          }
          appendRow(tr);
          for (j = 0; j < tr.children.length; j++) {
            var cellEl = tr.children[j];
            if (cellEl.querySelector && cellEl.querySelector('img,svg,video,canvas')) {
              shrinkMedia(cellEl, Math.max(24, bodyH - 80));
            }
          }
          for (j = 0; j < templates.length; j++) {
            var left = remaining[j];
            var text = left.textContent || '';
            if (!/\S/.test(text)) continue;
            var ends = textBoundaries(text);
            if (!ends.length) continue;
            var lo = 0, hi = ends.length - 1, best = 0;
            var cellNode = tr.children[j];
            while (lo <= hi) {
              var mid = (lo + hi) >> 1;
              var candidate = sliceElement(left, 0, ends[mid]);
              tr.replaceChild(candidate, cellNode);
              var okay = fits();
              tr.replaceChild(cellNode, candidate);
              if (okay) { best = mid; lo = mid + 1; } else hi = mid - 1;
            }
            if (best > 0) {
              var grown = sliceElement(left, 0, ends[best]);
              tr.replaceChild(grown, cellNode);
              remaining[j] = sliceElement(left, ends[best], text.length);
            } else {
              remaining[j] = sliceElement(left, ends[0], text.length);
            }
          }
          if (anyLeft()) {
            for (j = 0; j < tr.children.length; j++) {
              var rs = tr.children[j].getAttribute('rowspan');
              if (rs && rs !== '1') tr.children[j].setAttribute('rowspan', '1');
            }
            newPage();
          }
        }
      }
      openTable();
      for (k = 0; k < rows.length; k++) {
        var row = rows[k];
        var tb = ensureTable();
        tb.appendChild(row);
        if (fits()) continue;
        if (tb.childNodes.length > 1) {
          tb.removeChild(row);
          newPage();
          openTable();
          tb = tbody;
          tb.appendChild(row);
          if (fits()) continue;
        }
        tb.removeChild(row);
        splitRow(row);
      }
    }
    function splitChildren(el, outerAppend) {
      outerAppend = outerAppend || bodyAppend;
      var kids = [];
      var k;
      for (k = 0; k < el.childNodes.length; k++) kids.push(el.childNodes[k]);
      if (el.parentNode) el.parentNode.removeChild(el);
      var isOL = el.tagName === 'OL';
      var isLI = el.tagName === 'LI';
      var numbers = {};
      if (isOL) {
        var reversed = el.hasAttribute('reversed');
        var startAttr = parseInt(el.getAttribute('start'), 10);
        var liCount = 0;
        for (k = 0; k < kids.length; k++) {
          if (kids[k].nodeType === 1 && kids[k].tagName === 'LI') liCount++;
        }
        var nextNum = !isNaN(startAttr) ? startAttr : (reversed ? liCount : 1);
        for (k = 0; k < kids.length; k++) {
          if (kids[k].nodeType === 1 && kids[k].tagName === 'LI') {
            var valAttr = parseInt(kids[k].getAttribute('value'), 10);
            if (!isNaN(valAttr)) nextNum = valAttr;
            numbers[k] = nextNum;
            nextNum += reversed ? -1 : 1;
          }
        }
      }
      var currentNumber = 1;
      var shell = null, shellPage = null, shellCount = 0;
      function ensureShell() {
        if (!shell || shellPage !== current) {
          shell = el.cloneNode(false);
          if (isOL) shell.setAttribute('start', String(currentNumber));
          if (isLI && shellCount > 0) hideMarker(shell);
          outerAppend(shell);
          shellPage = current;
          shellCount++;
        }
        return shell;
      }
      function appendInShell(node) { ensureShell().appendChild(node); }
      for (k = 0; k < kids.length; k++) {
        var kid = kids[k];
        if (kid.nodeType === 3 && !/\S/.test(kid.nodeValue)) continue;
        if (isOL && kid.nodeType === 1 && kid.tagName === 'LI') currentNumber = numbers[k] || currentNumber;
        if (isBreak(kid)) {
          if (hasContent()) { newPage(); shell = null; shellPage = null; }
          continue;
        }
        var sh = ensureShell();
        var beforeKids = sh.childNodes.length;
        if (beforeKids > 0 && kid.nodeType === 1 && keepWithNext(kid)) {
          var nk = nextContent(kids, k);
          if (nk && nk.nodeType === 1) {
            sh.appendChild(kid);
            sh.appendChild(nk);
            var together = fits();
            sh.removeChild(nk);
            sh.removeChild(kid);
            if (!together) {
              newPage();
              shell = null; shellPage = null;
            }
          }
        }
        if (kid.nodeType === 1 && explicitBreak(kid, 'before') && hasContent()) {
          newPage();
          shell = null; shellPage = null;
        }
        sh = ensureShell();
        sh.appendChild(kid);
        var afterBreak = kid.nodeType === 1 && explicitBreak(kid, 'after');
        if (fits()) {
          if (afterBreak && hasContent()) { newPage(); shell = null; shellPage = null; }
          continue;
        }
        if (sh.childNodes.length > 1) {
          sh.removeChild(kid);
          newPage();
          shell = null; shellPage = null;
          sh = ensureShell();
          sh.appendChild(kid);
          if (fits()) {
            if (afterBreak && hasContent()) { newPage(); shell = null; shellPage = null; }
            continue;
          }
        }
        sh.removeChild(kid);
        if (!sh.childNodes.length && sh.parentNode) sh.parentNode.removeChild(sh);
        shell = null;
        shellPage = null;
        splitNode(kid, appendInShell);
        if (afterBreak && hasContent()) { newPage(); shell = null; shellPage = null; }
      }
    }
    function splitNode(node, append) {
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === 'TABLE') { splitTable(node, append); return; }
      if (hasBlockChildren(node)) { splitChildren(node, append); return; }
      splitInline(node, append);
    }
    function place(node, next) {
      if (isBreak(node)) {
        if (hasContent()) newPage();
        return;
      }
      if (node.nodeType === 3 && !/\S/.test(node.nodeValue)) return;
      if (node.nodeType === 1 && explicitBreak(node, 'before') && hasContent()) newPage();
      var had = hasContent();
      if (had && node.nodeType === 1 && keepWithNext(node) && next && next.nodeType === 1) {
        current.body.appendChild(node);
        current.body.appendChild(next);
        var pairFits = fits();
        current.body.removeChild(next);
        current.body.removeChild(node);
        if (!pairFits) { newPage(); had = false; }
      }
      current.body.appendChild(node);
      var afterBreak = node.nodeType === 1 && explicitBreak(node, 'after');
      if (fits()) {
        if (afterBreak && hasContent()) newPage();
        return;
      }
      if (!had) {
        splitNode(node);
        if (afterBreak && hasContent()) newPage();
        return;
      }
      var prev = node.previousSibling;
      while (prev && prev.nodeType === 3 && !/\S/.test(prev.nodeValue)) prev = prev.previousSibling;
      if (prev && prev.nodeType === 1 && keepWithNext(prev)) {
        splitNode(node);
        if (afterBreak && hasContent()) newPage();
        return;
      }
      current.body.removeChild(node);
      newPage();
      current.body.appendChild(node);
      if (fits()) {
        if (afterBreak && hasContent()) newPage();
        return;
      }
      splitNode(node);
      if (afterBreak && hasContent()) newPage();
    }
    function dedupeIds() {
      if (!wrap) return;
      var seen = {};
      var els = wrap.querySelectorAll('[id]');
      var i;
      for (i = 0; i < els.length; i++) {
        var el = els[i], id = el.getAttribute('id');
        if (!id) continue;
        if (seen[id]) {
          var n = 2;
          while (seen[id + '-' + n]) n++;
          var next = id + '-' + n;
          seen[next] = true;
          el.setAttribute('id', next);
        } else seen[id] = true;
      }
      seen = {};
      var names = wrap.querySelectorAll('a[name]');
      for (i = 0; i < names.length; i++) {
        var a = names[i], nm = a.getAttribute('name');
        if (!nm) continue;
        if (seen[nm]) a.removeAttribute('name'); else seen[nm] = true;
      }
    }
    /** Fills each TOC entry's page span from the page its heading landed on. */
    function fillTocPages() {
      if (!wrap) return;
      var pageMap = {}, p, i;
      for (p = 0; p < pages.length; p++) {
        var ids = pages[p].body.querySelectorAll('[id]');
        for (i = 0; i < ids.length; i++) {
          var el = ids[i];
          if (el.closest && el.closest('.ad-toc')) continue;
          var id = el.getAttribute('id');
          if (id && !Object.prototype.hasOwnProperty.call(pageMap, id)) pageMap[id] = p;
        }
      }
      var start = typeof pageStart === 'number' && isFinite(pageStart) && pageStart > 0 ? pageStart : 1;
      var spans = wrap.querySelectorAll('.ad-toc-page');
      for (i = 0; i < spans.length; i++) {
        var span = spans[i];
        var li = span.parentNode;
        var link = li && li.querySelector ? li.querySelector('a[href^="#"]') : null;
        if (!link) { span.textContent = ''; continue; }
        var target = (link.getAttribute('href') || '').slice(1);
        var at = Object.prototype.hasOwnProperty.call(pageMap, target) ? pageMap[target] : null;
        span.textContent = at === null ? '' : String(start + at);
      }
    }
    function imagesReady() {
      if (!wrap) return true;
      var imgs = wrap.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        if (imgs[i] && !imgs[i].complete) return false;
      }
      return true;
    }
    // Images can load after the first pass. Keep their natural sizes and any size change in the
    // page layout, so a late load triggers a fresh pass instead of leaving clipped pages.
    var imageSizes = {};
    function imageKey(img) { return img.getAttribute('src') || ''; }
    function rememberImages(root) {
      if (!root || !root.querySelectorAll) return;
      var imgs = root.querySelectorAll('img');
      for (var n = 0; n < imgs.length; n++) {
        var img = imgs[n];
        if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) continue;
        var key = imageKey(img);
        if (key) imageSizes[key] = { w: img.naturalWidth, h: img.naturalHeight };
      }
    }
    function applyImageSizes(root) {
      if (!root || !root.querySelectorAll) return;
      var imgs = root.querySelectorAll('img');
      for (var n = 0; n < imgs.length; n++) {
        var img = imgs[n];
        if (!img || img.hasAttribute('width') || img.hasAttribute('height')) continue;
        var size = imageSizes[imageKey(img)];
        if (!size) continue;
        img.setAttribute('width', String(size.w));
        img.setAttribute('height', String(size.h));
      }
    }
    function imageStamp(root) {
      if (!root || !root.querySelectorAll) return '';
      var imgs = root.querySelectorAll('img'), out = [];
      for (var n = 0; n < imgs.length; n++) {
        var r = imgs[n].getBoundingClientRect ? imgs[n].getBoundingClientRect() : { width: 0, height: 0 };
        out.push(Math.round(r.width * 10) / 10 + 'x' + Math.round(r.height * 10) / 10);
      }
      return out.join(',');
    }
    var lastKey = null;
    var lastImageStamp = '';
    function watchImages(root) {
      if (!root || !root.querySelectorAll) return;
      var imgs = root.querySelectorAll('img');
      for (var n = 0; n < imgs.length; n++) {
        (function (img) {
          if (!img || img.complete) return;
          var settle = function () {
            if (!wrap || !wrap.contains(img)) return;
            rememberImages(wrap);
            if (imageStamp(wrap) !== lastImageStamp) render(true);
          };
          img.addEventListener('load', settle);
          img.addEventListener('error', settle);
        })(imgs[n]);
      }
    }
    function render(force) {
      var key = sourceLength + '|' + JSON.stringify(cfg);
      if (!force && wrap && lastKey === key && imagesReady() && imageStamp(wrap) === lastImageStamp) return;
      if (wrap) rememberImages(wrap);
      if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
      wrap = document.createElement('div');
      wrap.className = 'print-pages';
      wrap.setAttribute('role', 'document');
      document.body.appendChild(wrap);
      pages = [];
      var sample = buildPage();
      wrap.appendChild(sample.el);
      bodyH = Math.max(1, innerH - sample.top.offsetHeight - sample.foot.offsetHeight);
      sample.body.style.height = bodyH + 'px';
      pages.push(sample);
      current = sample;
      var source = document.createElement('div');
      for (var sn = 0; sn < sourceNodes.length; sn++) source.appendChild(sourceNodes[sn].cloneNode(true));
      applyImageSizes(source);
      var nodes = Array.prototype.slice.call(source.childNodes);
      var i;
      for (i = 0; i < nodes.length; i++) place(nodes[i], nextContent(nodes, i));
      while (pages.length > 1 && !pages[pages.length - 1].body.childNodes.length) {
        var last = pages.pop();
        last.el.parentNode.removeChild(last.el);
      }
      dedupeIds();
      fillTocPages();
      for (i = 0; i < pages.length; i++) {
        if (showsPageNumber(i)) pages[i].number.textContent = pageLabel(i, pages.length);
        else pages[i].number.textContent = '';
        pages[i].el.setAttribute('aria-label', 'Page ' + (i + 1) + ' of ' + pages.length);
      }
      fitPage();
      lastKey = key;
      lastImageStamp = imageStamp(wrap);
      watchImages(wrap);
    }
    render(true);
    window.addEventListener('load', function () { render(true); });
    window.addEventListener('beforeprint', function () { render(false); });
    window.addEventListener('resize', fitPage);
  }

  // The editor calls the paginator on its own print window; tests use the same function.
  AuroraDocs._printPaginate = printPaginate;

  /** The paged document shared by print and print preview. */
  P._printDocument = function (preview) {
    var cfg = this._printConfig();
    var self = this;
    var title = escapeText(this.options.title || this.options.id || document.title || 'AuroraDocs');
    var html = this.getHTML();
    function expandSpec(value) {
      var spec = value && typeof value === 'object'
        ? { left: value.left, center: value.center, right: value.right }
        : { left: '', center: value, right: '' };
      return { left: self._printTokens(spec.left == null ? '' : spec.left, cfg),
        center: self._printTokens(spec.center == null ? '' : spec.center, cfg),
        right: self._printTokens(spec.right == null ? '' : spec.right, cfg) };
    }
    function specHasText(spec) { return !!(spec && (spec.left || spec.center || spec.right)); }
    function compactSpec(spec) {
      if (!spec.left && !spec.right) return spec.center;
      return spec;
    }
    function slotsHtml(spec) {
      if (!spec) return '';
      if (!spec.left && !spec.right) return escapeText(spec.center || '');
      return '<span class="print-slot print-slot-left">' + escapeText(spec.left) + '</span>'
        + '<span class="print-slot print-slot-center">' + escapeText(spec.center) + '</span>'
        + '<span class="print-slot print-slot-right">' + escapeText(spec.right) + '</span>';
    }
    function buildOverride(raw) {
      if (!raw || typeof raw !== 'object') return null;
      var out = null;
      if (Object.prototype.hasOwnProperty.call(raw, 'header')) {
        out = out || {};
        out.header = compactSpec(expandSpec(raw.header));
      }
      if (Object.prototype.hasOwnProperty.call(raw, 'footer')) {
        out = out || {};
        out.footer = compactSpec(expandSpec(raw.footer));
      }
      if (Object.prototype.hasOwnProperty.call(raw, 'pageNumbers')) {
        out = out || {};
        out.pageNumbers = raw.pageNumbers !== false;
      }
      return out;
    }
    var headerValue = cfg.header;
    var headerSpec = expandSpec(headerValue);
    if (!specHasText(headerSpec) && cfg.title) headerSpec = expandSpec('{title}');
    var footerSpec = expandSpec(cfg.footer);
    var firstData = buildOverride(cfg.firstPage);
    var evenData = buildOverride(cfg.evenPage);
    var wmCss = ".ad-watermark{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;overflow:hidden;pointer-events:none;user-select:none;opacity:.14;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ad-watermark-text{display:block;font-family:sans-serif;font-weight:700;line-height:1.1;letter-spacing:.04em;white-space:nowrap;color:inherit}.ad-watermark-logo{display:block;width:auto;height:auto;max-width:min(40vw,320px);max-height:40vh;object-fit:contain}.ad-watermark-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));width:100%;height:100%;align-items:center;justify-items:center;gap:16px 24px}.ad-watermark-cell{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;max-width:100%;min-width:0}@media print{.ad-watermark.ad-watermark{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ad-watermark .ad-watermark-grid{break-inside:avoid}}";
    var css = '@page{size:' + cfg.pageSize + ';margin:' + cfg.margin + '}' +
      'body{font:16px/1.5 system-ui,sans-serif;margin:0;color:#000;overflow-wrap:anywhere;word-break:break-word}' +
      'table{border-collapse:collapse}td,th{border:1px solid #888;padding:4px}th{text-align:start}' +
      'img{max-width:100%}hr{border:0;border-top:1px solid #888}hr.page-break{border:0;break-after:page;page-break-after:always;height:0;margin:0}' +
      '.page-break-before,.break-before,[data-page-break="before"],[data-page-break="both"]{break-before:page;page-break-before:always}' +
      '.page-break-after,.break-after,[data-page-break="after"],[data-page-break="both"]{break-after:page;page-break-after:always}' +
      'pre{white-space:pre-wrap;background:#f3f4f6;padding:8px;break-inside:avoid}' +
      'blockquote{border-left:3px solid #888;margin-left:0;padding-left:1em;break-inside:avoid}h1,h2,h3,h4,h5,h6{break-after:avoid}' +
      // PDF bookmarks, so a printed PDF keeps a navigable outline (Chrome and Firefox read these).
      'h1{bookmark-level:1}h2{bookmark-level:2}h3{bookmark-level:3}h4{bookmark-level:4}h5{bookmark-level:5}h6{bookmark-level:6}' +
      'tr,img{break-inside:avoid}thead{display:table-header-group}' +
      '.footnotes{break-inside:auto;border-top:1px solid #888;margin-top:1.5em;font-size:.9em}' +
      '.footnotes li{break-inside:avoid;white-space:pre-line}' +
      '.footnotes li a[href*="fnref-"]{display:none}' +
      '.footnote-ref a{text-decoration:none;color:inherit}' +
      '.docx-header,.docx-footer{border:1px solid #bbb;padding:.5em;margin:.5em 0;font-size:.9em}' +
      '.docx-comment{background:#fff3b0}.docx-del{text-decoration:line-through;color:#b00}.docx-ins{text-decoration:underline}' +
      '.running{position:fixed;left:0;right:0;color:#555;font:10px system-ui,sans-serif;display:none}' +
      '.running-top{top:0}.running-bottom{bottom:0}' +
      '.print-page{box-sizing:border-box;overflow:hidden;background:#fff;break-after:page;page-break-after:always}' +
      '.print-page:last-child{break-after:auto;page-break-after:auto}' +
      '.print-page-body{overflow:hidden}' +
      '.print-page .running{display:block;position:static;left:auto;right:auto}' +
      '.print-page .running:empty{display:none}' +
      '.print-page .running.has-slots{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:baseline;direction:ltr}' +
      '.print-slot-left{grid-column:1;text-align:start}.print-slot-center{grid-column:2;text-align:center}.print-slot-right{grid-column:3;text-align:end}' +
      '.print-page-footer{display:flex;align-items:baseline;gap:12px;color:#555;font:10px system-ui,sans-serif}' +
      '.print-page-footer .running-bottom{flex:1 1 auto}' +
      '.print-page-number{flex:none;white-space:nowrap;text-align:end}' +
      '.print-page-number:empty{display:none}' +
      '@media screen{.print-pages{padding:16px 0;background:#e5e7eb;zoom:var(--print-fit,1)}.print-page{margin:0 auto 16px;box-shadow:0 1px 4px rgba(0,0,0,.2)}}' +
      '.preview-bar{display:flex;gap:8px;align-items:center;padding:10px 16px;background:#f3f4f6;border-bottom:1px solid #ccc;font:13px system-ui,sans-serif}' +
      '.preview-bar button{padding:6px 14px;border:1px solid #888;border-radius:5px;background:#fff;cursor:pointer}' +
      // The saved markup can carry the plugin blocks; the print window has no editor stylesheet.
      '.ad-tabs{position:relative;display:flex;flex-wrap:wrap;align-items:flex-start;border:1px solid #bbb;border-radius:6px;margin:10px 0;padding:8px}' +
      '.ad-tab{display:contents}' +
      '.ad-tab>input[type="radio"]{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}' +
      '.ad-tab>label{display:inline-block;padding:4px 10px;margin:0 4px 6px 0;border:1px solid #bbb;border-radius:5px}' +
      '.ad-tab>input[type="radio"]:checked+label{background:#444;border-color:#444;color:#fff}' +
      '.ad-tab>.ad-tab-panel{order:1;flex:1 0 100%;min-width:0;display:none;border-top:1px solid #bbb;margin-top:2px;padding-top:6px}' +
      '.ad-tab>input[type="radio"]:checked~.ad-tab-panel{display:block}' +
      '.ad-gallery{margin:10px 0}' +
      '.ad-gallery-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}' +
      '.ad-gallery-item{margin:0}' +
      '.ad-gallery-item img{display:block;max-width:100%;height:auto}' +
      '.ad-gallery-item figcaption,.ad-gallery>.ad-gallery-caption{margin-top:4px;font-size:.875em;color:#555;text-align:start}' +
      'figure{margin:0}figure,.ad-gallery,.ad-tabs{break-inside:avoid}' +
      '.ad-toc{margin:10px 0}.ad-toc-list{list-style:none;padding-left:0;margin:0}' +
      '.ad-toc-list li{display:flex;align-items:baseline;gap:8px}' +
      '.ad-toc-list li+li{margin-top:4px}' +
      '.ad-toc-list a{flex:1 1 auto;min-width:0;color:inherit;text-decoration:none}' +
      '.ad-toc-page{flex:none;white-space:nowrap;text-align:end}.ad-toc-page:empty{display:none}' +
      '@media print{.preview-bar{display:none}body{margin:0}.running{display:block}}' +
      wmCss;
    var bar = preview ? '<div class="preview-bar"><strong>' + escapeText(this.t('printPreview')) + '</strong><button type="button" id="print-preview-button">' + escapeText(this.t('printNow')) + '</button></div>' : '';
    var running = '<div class="running running-top" aria-hidden="true">' + slotsHtml(headerSpec) + '</div>' +
      '<div class="running running-bottom" aria-hidden="true">' + slotsHtml(footerSpec) + '</div>';
    // A table-of-contents block needs the pager even with no header, footer or page number,
    // because each entry takes the page its heading lands on.
    var hasToc = false;
    try {
      var tocProbe = document.createElement('div');
      AuroraDocs.setHTML(tocProbe, html);
      hasToc = !!(tocProbe.querySelector && tocProbe.querySelector('.ad-toc-page'));
    } catch (e) { hasToc = false; }
    var needPager = cfg.pageNumbers || specHasText(headerSpec) || specHasText(footerSpec) || hasToc
      || !!(cfg.firstPage && (cfg.firstPage.header !== undefined || cfg.firstPage.footer !== undefined || cfg.firstPage.pageNumbers === true))
      || !!(cfg.evenPage && (cfg.evenPage.header !== undefined || cfg.evenPage.footer !== undefined
        || cfg.evenPage.pageNumbers === true));
    this._printPagerData = needPager ? {
      pageSize: cfg.pageSize, margin: cfg.margin, header: compactSpec(headerSpec), footer: compactSpec(footerSpec),
      pageNumbers: cfg.pageNumbers, pageNumberFormat: cfg.pageNumberFormat, pageNumberStart: cfg.pageNumberStart,
      firstPage: firstData, evenPage: evenData
    } : null;
    var lang = escapeText(this.options.lang || 'en');
    var dir = '';
    try {
      var editableDir = this.editable && this.editable.getAttribute ? this.editable.getAttribute('dir') : '';
      if (editableDir === 'rtl' || editableDir === 'auto') dir = editableDir;
      else if (!editableDir && this.editable && window.getComputedStyle(this.editable).direction === 'rtl') dir = 'rtl';
    } catch (e) { dir = ''; }
    var meta = '<meta name="generator" content="AuroraDocs">'
      + (cfg.author ? '<meta name="author" content="' + escapeText(cfg.author) + '">' : '');
    // Relative pictures and links in the saved document resolve against the editor's page.
    var base = '';
    try { base = '<base href="' + escapeText(location.href.replace(/[?#].*$/, '')) + '">'; } catch (e) { base = ''; }
    return '<!doctype html><html lang="' + lang + '"' + (dir ? ' dir="' + dir + '"' : '')
      + '><head><meta charset="utf-8">' + base + meta + '<title>' + title + '</title><style>' + css
      + '</style></head><body>' + bar + running + '<div id="print-content">' + html + '</div></body></html>';
  };

  /** Runs the print paginator and preview Print button on a window the editor opened. */
  P._applyPrintPager = function (w) {
    if (!w || !w.document) return false;
    var d = w.document;
    if (typeof d.getElementById === 'function') {
      var button = d.getElementById('print-preview-button');
      if (button && !button._auroraPrintBound) {
        button._auroraPrintBound = true;
        button.addEventListener('click', function () { if (typeof w.print === 'function') w.print(); });
      }
    }
    if (!this._printPagerData || !d.body || typeof d.getElementById !== 'function') return false;
    printPaginate(w, this._printPagerData);
    return true;
  };

  /** Prints only the editor content in a clean window. options.preview opens the preview instead. */
  P.print = function (opts) {
    if (opts && opts.preview) return this.printPreview();
    var w = window.open('', '_blank', 'width=800,height=900');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(false))); doc.close();
    this._applyPrintPager(w);
    // Wait for the page and its pictures before printing, so the page breaks are final.
    var printed = false;
    var finish = function () {
      if (printed) return;
      printed = true;
      if (typeof w.focus === 'function') w.focus();
      if (typeof w.print === 'function') w.print();
    };
    var d = w.document || {};
    var pendingImages = function () {
      var imgs = d.images;
      if (!imgs || !imgs.length) return false;
      for (var i = 0; i < imgs.length; i++) if (imgs[i] && !imgs[i].complete) return true;
      return false;
    };
    if (!w.addEventListener || (d.readyState === 'complete' && !pendingImages())) { finish(); return; }
    var started = Date.now();
    var waiting = false;
    var check = function () {
      if (waiting) return;
      if (d.readyState === 'complete' && !pendingImages()) { waiting = true; finish(); return; }
      if (Date.now() - started > 1500) { waiting = true; finish(); return; }
      setTimeout(check, 30);
    };
    w.addEventListener('load', check);
    check();
  };

  /** A page-aware preview in a clean window; the Print button there opens the browser dialog. */
  P.printPreview = function () {
    var w = window.open('', '_blank', 'width=900,height=1000');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return null; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(true))); doc.close();
    this._applyPrintPager(w);
    if (typeof w.focus === 'function') w.focus();
    return w;
  };

  function escapeText(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /**
   * Finds `trigger` before the caret in its text node. Returns `{ node, start, end, query }` where
   * `query` is the text after the trigger, or null when the trigger is missing, inside a word, or
   * followed by whitespace.
   */
  function triggerQuery(ed, trigger) {
    if (!trigger) return null;
    var sel = ed._currentRange();
    if (!sel || !sel.collapsed) return null;
    var node = sel.startContainer;
    if (node.nodeType !== 3) return null;
    var before = node.data.slice(0, sel.startOffset);
    var idx = before.lastIndexOf(trigger);
    if (idx < 0) return null;
    var q = before.slice(idx + trigger.length);
    if (/\s/.test(q)) return null;
    if (idx > 0 && !/\s/.test(before.charAt(idx - 1))) return null;
    return { node: node, start: idx, end: sel.startOffset, query: q };
  }

  var chunkLoads = {};
  var CHUNK_TIMEOUT_MS = 15000;

  /**
   * Loads one lazy plugin chunk, once. Resolves the global the chunk registers; rejects when the
   * script fails, does not register it, or does not finish within `timeout` milliseconds (default
   * 15000). A failed or timed-out script is removed and forgotten, so a later call retries the
   * same URL. A page that already has the global (the full bundle) fetches nothing.
   */
  function loadChunk(url, globalName, timeout) {
    if (!globalName) return Promise.reject(new Error('chunk global name is required'));
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (!url) return Promise.reject(new Error('no chunk URL'));
    if (chunkLoads[url]) return chunkLoads[url];
    var wait = Number(timeout) > 0 ? Number(timeout) : CHUNK_TIMEOUT_MS;
    var timer = 0;
    var promise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = typeof AuroraDocs.scriptURL === 'function' ? AuroraDocs.scriptURL(url) : url;
      var settled = false;
      function settle() {
        settled = true;
        clearTimeout(timer);
      }
      function fail(message) {
        if (settled) return;
        settle();
        delete chunkLoads[url];
        if (script.parentNode) script.parentNode.removeChild(script);
        reject(new Error(message));
      }
      script.onload = function () {
        if (settled) return;
        if (!window[globalName]) return fail('chunk did not register ' + globalName);
        settle();
        delete chunkLoads[url];
        resolve(window[globalName]);
      };
      script.onerror = function () { fail('chunk failed to load'); };
      timer = setTimeout(function () { fail('chunk load timed out'); }, wait);
      document.head.appendChild(script);
    });
    chunkLoads[url] = promise;
    return promise;
  }

  /* ---------- autosave ---------- */

  /**
   * options.autosave = { interval } in milliseconds (default 30000), or a truthy value for the default.
   * The save goes to the editor's own save option (save.url), not to a URL in this object.
   * Saves only when the content changed since the last save. Uses save() so the dirty state
   * and save events behave as for a manual save.
   */
  P._startAutosave = function () {
    // A form submit saves and leaves the page: an interval would reload it over and over.
    if (this._saveVia && this._saveVia() === 'button') return;
    var cfg = this.options.autosave;
    if (!cfg) return;
    var self = this;
    var base = (cfg && cfg.interval) || 30000;
    var failures = 0;
    var inFlight = false;
    // Each tick checks the editor and saves only when it changed. A tick is skipped while a save
    // is still in flight, and after a failure the wait doubles (up to 5 minutes), so a server that
    // is down is not hit every interval.
    function tick() {
      if (inFlight || !self._dirty || self._readOnly || self.mode === 'code') { schedule(); return; }
      inFlight = true;
      self.save().then(function () { failures = 0; }, function () {
        failures++;
        self.notify(self.t('autosaveFailed') || 'Autosave failed', 'error');
      }).then(function () { inFlight = false; schedule(); });
    }
    function schedule() {
      if (self._destroyed) return;
      var wait = failures ? Math.min(base * Math.pow(2, failures), 300000) : base;
      self._autosaveTimer = setTimeout(tick, wait);
    }
    schedule();
    this.on && this.on('destroy', function () { clearTimeout(self._autosaveTimer); });
  };

  /* ---------- draft recovery ---------- */

  /**
   * options.drafts keeps a local copy of unsaved content, so a reload, crash or closed tab does
   * not lose work. null (the default) is off. true turns it on with the defaults below.
   *
   *   storage  'local' (localStorage, survives a browser restart) or 'session' (this tab only)
   *   key      storage key; default 'auroradocs:draft:' + options.id, the container's
   *            data-draft-id, its id, or (for a container with no id) its position in the page
   *   interval milliseconds after the last edit before the copy is written (default 800)
   *   restore  'prompt' shows a Restore / Discard banner on load, 'auto' restores at once,
   *            false only records the draft (use draft() and restoreDraft() yourself)
   *   maxBytes largest copy to store, in characters (default 2 MB). Above it the write is refused
   *            before it can hit the browser quota, so a huge document cannot fill storage with
   *            a copy that would fail to save silently.
   *
   * The copy is the sanitised HTML, and restoring it runs it through the sanitiser again, so a
   * draft cannot introduce markup the editor would refuse. A successful save clears it.
   */
  P._draftConfig = function () {
    var cfg = this.options.drafts;
    if (!cfg) return null;
    var o = cfg === true ? {} : cfg;
    return {
      storage: o.storage === 'session' ? 'session' : 'local',
      key: o.key || null,
      interval: o.interval > 0 ? o.interval : 800,
      restore: o.restore === undefined ? 'prompt' : o.restore,
      maxBytes: o.maxBytes > 0 ? o.maxBytes : 2 * 1024 * 1024
    };
  };

  P._draftKey = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    if (cfg.key) return cfg.key;
    // options.id defaults to the generated instance name (aurora-1, aurora-2, …), which is stable
    // within a page but shifts if editors are created conditionally. The container's own id, the
    // data-draft-id the page gave it, or (for a host with neither) its position in the page, is
    // the stable name a reload can find again.
    return 'auroradocs:draft:' + (this._draftId || this.ns);
  };

  /** The storage object, or null when storage is unavailable (private mode, a blocked cookie jar). */
  P._draftStore = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    try {
      return cfg.storage === 'session' ? window.sessionStorage : window.localStorage;
    } catch (e) {
      return null;
    }
  };

  /** The stored draft as { html, at }, or null. Never throws: unreadable storage reads as no draft. */
  P.draft = function () {
    var store = this._draftStore();
    if (!store) return null;
    try {
      var raw = store.getItem(this._draftKey());
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.html !== 'string' || typeof data.at !== 'number') return null;
      return { html: data.html, at: data.at, markup: typeof data.markup === 'string' ? data.markup : null };
    } catch (e) {
      return null;
    }
  };

  /**
   * Writes the draft now. Returns false when drafts are off, the document is over maxBytes, or
   * storage refuses the write. draftError() says which, so a host can tell a full quota from a
   * document that is simply too large for a copy to be worth keeping.
   */
  P.saveDraft = function () {
    var cfg = this._draftConfig();
    if (!cfg) return false;   // drafts are off: not a failure, so draftError() stays null
    var store = this._draftStore();
    if (!store) { this._draftError = 'unavailable'; return false; }
    // The profile is part of the copy: restoring it later can tell a draft written as rich HTML
    // from one written in the profile the editor is in now, instead of guessing from the content.
    var payload = JSON.stringify({ html: this.getHTML(), at: Date.now(), markup: this.markup, version: AuroraDocs.VERSION });
    // Measured in characters rather than bytes: the limit is a guard against filling the origin's
    // storage, and this is the cheapest conservative approximation available synchronously.
    if (payload.length > cfg.maxBytes) {
      this._draftError = 'too-large';
      this._warnDraft('too-large');
      return false;
    }
    try {
      store.setItem(this._draftKey(), payload);
      this._draftError = null;
      this._draftWarned = null;
      return true;
    } catch (e) {
      this._draftError = 'quota';
      this._warnDraft('quota');
      return false;
    }
  };

  /** Why the last saveDraft() failed: 'too-large' | 'quota' | 'unavailable', or null. */
  P.draftError = function () { return this._draftError || null; };

  /** Tells the writer once per cause, instead of on every debounced retry. */
  P._warnDraft = function (reason) {
    if (this._draftWarned === reason) return;
    this._draftWarned = reason;
    this.notify(this.t(reason === 'too-large' ? 'draftTooLarge' : 'draftStorageFull'), 'error', 8000);
  };

  /** Removes the stored draft. */
  P._clearDraft = function () {
    var store = this._draftStore();
    this._dismissDraftNotice();
    if (!store) return;
    try { store.removeItem(this._draftKey()); } catch (e) { /* storage may be read-only */ }
  };

  P._dismissDraftNotice = function () {
    if (this._draftNotice && this._draftNotice.parentNode) this._draftNotice.parentNode.removeChild(this._draftNotice);
    this._draftNotice = null;
  };

  /**
   * Applies the stored draft. Returns false when there is none, or when the restore was refused.
   * The content is sanitised again and written in the current profile.
   */
  P.restoreDraft = function (opts) {
    var d = this.draft();
    if (!d) return false;
    var quiet = !!(opts && opts.quiet);
    // A draft can be richer than the profile the editor is in now (the host changed `markup`
    // between sessions, or the draft predates a switch). Writing it converts the copy, and the
    // debounced save then replaces the stored draft with the converted one, so ask first or say
    // what the restore drops instead of flattening the draft silently.
    if (!quiet && this._lossesIn(d.html, this.markup)) {
      if (this.options.confirmMarkup === 'dialog' && typeof this.requestMarkup === 'function') {
        // The switch dialog is the place to ask: it names both profiles and can switch back.
        this.requestMarkup(d.markup || 'html').then(function (ok) {
          if (ok) this.restoreDraft({ quiet: true });
        }.bind(this));
        return true;
      }
      if (this.options.confirmMarkup) {
        if (typeof window.confirm === 'function' && !window.confirm(this.t('draftMarkupConfirm'))) return false;
      } else {
        this.notify(this.t('draftMarkupWarn'), 'error', 10000);
      }
    }
    this.setHTML(d.html, { quiet: true });
    this._dismissDraftNotice();
    this.notify(this.t('draftRestored'), 'ok');
    return true;
  };

  /** Forgets the stored draft. */
  P.discardDraft = function () {
    this._clearDraft();
    this.notify(this.t('draftDiscarded'), 'ok');
  };

  P._showDraftNotice = function (d) {
    if (this._draftNotice || !this.root) return;
    var self = this;
    var when = '';
    try { when = new Date(d.at).toLocaleString(); } catch (e) { when = ''; }
    var text = this.t('draftFound') + (when ? ' \u00b7 ' + when : '');
    var restore = make('button', { type: 'button', class: 'aurora-draft-restore', text: this.t('draftRestore') });
    var discard = make('button', { type: 'button', class: 'aurora-draft-discard', text: this.t('draftDiscard') });
    restore.addEventListener('click', function () { self.restoreDraft(); });
    discard.addEventListener('click', function () { self.discardDraft(); });
    var box = make('div', { class: 'aurora-draft', role: 'status' }, [
      make('span', { class: 'aurora-draft-text', text: text }), restore, discard
    ]);
    this._draftNotice = box;
    this.root.insertBefore(box, this.root.firstChild);
  };

  /** Called once at init: starts the debounced writes and offers an existing draft. */
  P._startDrafts = function () {
    var cfg = this._draftConfig();
    if (!cfg) return;
    var self = this;
    var timer = null;
    this.on('change', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (!self._destroyed) self.saveDraft(); }, cfg.interval);
    });
    this.on('destroy', function () { clearTimeout(timer); });

    // Another tab writing this document's draft would be silently overwritten by the next autosave
    // here. Only local storage is shared between tabs, and only unsaved work is worth warning about.
    if (cfg.storage === 'local' && typeof window !== 'undefined') {
      var draftKey = this._draftKey();
      var onStorage = function (e) {
        if (self._destroyed || e.key !== draftKey || !self.isDirty()) return;
        self.notify(self.t('draftOtherTab'), 'error', 8000);
      };
      window.addEventListener('storage', onStorage);
      this.on('destroy', function () { window.removeEventListener('storage', onStorage); });
    }

    var d = this.draft();
    if (!d) return;
    // A copy that matches the content on the page is not worth offering, and restoring it would
    // mark an unchanged document dirty. Drop it and move on.
    if (d.html === this.getHTML()) { this._clearDraft(); return; }
    if (cfg.restore === 'auto') { this.restoreDraft(); return; }
    if (cfg.restore === 'prompt') this._showDraftNotice(d);
  };

  /* ---------- special characters and emoji ---------- */

  /** Lower-case, accent-folded text for emoji search (composed and decomposed accents agree). */
  function foldEmoji(value) {
    var s = String(value == null ? '' : value).toLowerCase();
    try { if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (err) { /* old engine */ }
    return s;
  }

  /** Turns a shortcode such as :thumbs_up: into search words ("thumbs up"). */
  function foldEmojiQuery(value) {
    var s = foldEmoji(String(value == null ? '' : value).trim());
    if (s.charAt(0) === ':') s = s.replace(/^:+|:+$/g, '');
    return s.replace(/_+/g, ' ');
  }

  /** The picker category for an EMOJI row; objects also cover travel, places and activities. */
  function emojiCat(i) {
    if (i <= 3 || (i >= 20 && i <= 31) || (i >= 192 && i <= 199)) return 'faces';
    if (i === 4 || i === 5 || (i >= 32 && i <= 41) || (i >= 44 && i <= 68) || (i >= 200 && i <= 202)) return 'hands';
    if (i === 7 || (i >= 76 && i <= 97) || (i >= 113 && i <= 122) || (i >= 203 && i <= 208)) return 'nature';
    if ((i >= 98 && i <= 103) || (i >= 209 && i <= 213)) return 'food';
    if ((i >= 173 && i <= 191) || (i >= 69 && i <= 75) || [8, 9, 10, 11, 18, 19, 42, 43].indexOf(i) >= 0) return 'symbols';
    return 'objects';
  }

  P._charPopover = function () {
    var self = this;
    var lang = this.options.lang;
    // A host can give each editor its own tone and recent list by setting a prefix.
    // An empty string, null or false turns local storage off and keeps the lists in memory.
    var prefixOpt = this.options.charStoragePrefix;
    if (prefixOpt === undefined) prefixOpt = 'auroradocs';
    var prefix = prefixOpt ? String(prefixOpt) : '';
    var store = null;
    if (prefix) {
      try { store = window.localStorage || null; } catch (err) { store = null; }
    }
    var memoryRecent = this._charRecent || (this._charRecent = []);
    var wrap = make('div', { class: 'aurora-chars' });
    var head = make('div', { class: 'aurora-chars-head' });
    wrap.appendChild(head);
    var search = make('input', {
      type: 'search', class: 'aurora-chars-search',
      placeholder: this.t('emojiSearchPlaceholder'), 'aria-label': this.t('emojiSearch')
    });
    head.appendChild(search);
    var TONE_KEY = prefix + '.emoji-tone';
    var RECENT_KEY = prefix + '.recent-chars';
    var storedTone = null;
    if (store) {
      try { storedTone = store.getItem(TONE_KEY); } catch (err) { /* storage can be disabled */ }
    } else if (this._charTone !== undefined) {
      storedTone = this._charTone;
    }
    var tone = null;
    if (storedTone !== null) {
      TONES.forEach(function (entry) { if (entry.mod === storedTone) tone = storedTone; });
    }
    function toneIndex() {
      var want = tone === null ? '' : tone;
      for (var i = 0; i < TONES.length; i++) if (TONES[i].mod === want) return i;
      return 0;
    }
    function items(rows, special) {
      return rows.map(function (row, idx) {
        var extra = lang === 'de' && DE_KEYWORDS[row[0]] ? ' ' + DE_KEYWORDS[row[0]] : '';
        var name = lang === 'de' ? row[2] : row[1];
        var item = {
          ch: row[0], name: name, keywords: (row[3] || '') + extra,
          cat: special ? 'special' : emojiCat(idx)
        };
        item.shortcode = foldEmoji(name).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return item;
      });
    }
    var emojiItems = items(EMOJI, false);
    var specialItems = items(SPECIAL, true);
    var byChar = {};
    emojiItems.concat(specialItems).forEach(function (item) { byChar[item.ch] = item; });
    function recentItem(ch) {
      if (byChar[ch]) return byChar[ch];
      for (var base in byChar) {
        if (!Object.prototype.hasOwnProperty.call(byChar, base) || !TONE_CAPABLE[base]) continue;
        for (var ti = 1; ti < TONES.length; ti++) {
          if (toneChar(base, TONES[ti].mod) === ch) {
            return { ch: ch, name: byChar[base].name, keywords: byChar[base].keywords, toneBase: base };
          }
        }
      }
      return null;
    }
    function charFor(item) {
      // A recent toned character keeps its saved tone until a tone button is used.
      if (item.toneBase) return tone === null ? item.ch : toneChar(item.toneBase, tone);
      return toneChar(item.ch, tone);
    }
    var allEntries = [];
    var toneButtons = [];
    var toneRow = make('div', { class: 'aurora-chars-tone', role: 'group', 'aria-label': this.t('emojiTone') });
    toneRow.appendChild(make('span', { class: 'aurora-chars-tone-label', text: this.t('emojiTone') }));
    TONES.forEach(function (entry, i) {
      var btn = make('button', {
        type: 'button', 'aria-label': self.t('emojiTone') + ': ' + self.t(entry.key),
        title: self.t(entry.key), 'aria-pressed': i === toneIndex() ? 'true' : 'false'
      });
      btn.style.setProperty('--tone', entry.color);
      btn.addEventListener('click', function () {
        tone = entry.mod;
        self._charTone = tone;
        if (store) { try { store.setItem(TONE_KEY, tone); } catch (err) { /* storage can be disabled */ } }
        toneButtons.forEach(function (b, j) { b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
        allEntries.forEach(function (en) { en.button.textContent = charFor(en.item); });
        search.focus();
      });
      toneRow.appendChild(btn);
      toneButtons.push(btn);
    });
    var activeCat = 'all';
    var catRow = make('div', { class: 'aurora-chars-cats', role: 'group', 'aria-label': this.t('emojiCategories') });
    var catButtons = [];
    [['all', 'emojiAll'], ['faces', 'emojiFaces'], ['hands', 'emojiHands'], ['nature', 'emojiNature'],
      ['food', 'emojiFood'], ['objects', 'emojiObjects'], ['symbols', 'emojiSymbols']].forEach(function (def) {
      var btn = make('button', {
        type: 'button', class: 'aurora-chars-cat', text: self.t(def[1]), 'data-cat': def[0],
        'aria-pressed': def[0] === 'all' ? 'true' : 'false'
      });
      btn.addEventListener('click', function () {
        activeCat = def[0];
        catButtons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        if (search.value) search.value = '';
        filter();
        search.focus();
      });
      catRow.appendChild(btn);
      catButtons.push(btn);
    });
    head.appendChild(catRow);
    head.appendChild(toneRow);
    var metaRow = make('div', { class: 'aurora-chars-meta', hidden: true });
    var countEl = make('span', { class: 'aurora-chars-count', 'aria-live': 'polite', 'aria-atomic': 'true' });
    var undoClear = make('button', { type: 'button', class: 'aurora-chars-undo', hidden: true, text: self.t('undo') });
    undoClear.addEventListener('click', undoRecents);
    metaRow.appendChild(countEl);
    metaRow.appendChild(undoClear);
    head.appendChild(metaRow);
    var statusEl = make('span', { class: 'aurora-sr-only aurora-chars-status', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    head.appendChild(statusEl);
    function announce(message) { statusEl.textContent = message; }
    function syncHead() {
      wrap.style.setProperty('--aurora-chars-head-h', Math.ceil(head.getBoundingClientRect().height) + 'px');
    }
    wrap._auroraOpened = syncHead;
    var groups = [];
    var recentGroup = null;
    var undoState = null;
    var removeMode = false;
    function syncUndo() { undoClear.hidden = !undoState; }
    function addGroup(list, labelText, isRecent) {
      var section = make('div', { class: 'aurora-chars-group' });
      var labelEl = make('div', { class: 'aurora-chars-label' + (isRecent ? ' aurora-chars-label-row' : ''), text: isRecent ? '' : labelText });
      if (isRecent) {
        labelEl.appendChild(make('span', { text: labelText }));
        var actions = make('span', { class: 'aurora-chars-actions' });
        var clearBtn = make('button', { type: 'button', class: 'aurora-chars-clear', text: self.t('emojiClear') });
        clearBtn.addEventListener('click', clearRecents);
        var removeBtn = make('button', {
          type: 'button', class: 'aurora-chars-remove', text: self.t('remove'),
          'aria-label': self.t('remove'), 'aria-pressed': 'false'
        });
        removeBtn.addEventListener('click', function () {
          removeMode = !removeMode;
          removeBtn.setAttribute('aria-pressed', removeMode ? 'true' : 'false');
          section.classList.toggle('aurora-chars-removing', removeMode);
        });
        actions.appendChild(clearBtn);
        actions.appendChild(removeBtn);
        labelEl.appendChild(actions);
      }
      section.appendChild(labelEl);
      var grid = make('div', { class: 'aurora-chars-grid', role: 'group', 'aria-label': labelText });
      var entries = [];
      list.forEach(function (item) {
        var button = make('button', {
          type: 'button', class: 'aurora-char' + (isRecent ? ' aurora-char-recent' : ''), text: charFor(item),
          'aria-label': item.name, title: item.name
        });
        button.tabIndex = -1;
        button.addEventListener('click', function () {
          if (isRecent && removeMode) { removeRecent(item.ch); return; }
          var ch = charFor(item);
          remember(ch);
          self._closePopover(); self._restoreRange(); self.insertText(ch);
        });
        if (isRecent) {
          button.addEventListener('contextmenu', function (event) {
            event.preventDefault();
            removeRecent(item.ch);
          });
        }
        grid.appendChild(button);
        var shortcode = item.shortcode || '';
        var hay = foldEmoji(item.ch + ' ' + item.name + ' ' + (item.keywords || '') + ' ' + shortcode + ' ' + shortcode.replace(/_/g, ' ') + ' ' + labelText);
        var entry = {
          button: button, item: item, isRecentEntry: !!isRecent, order: entries.length,
          hay: hay, foldName: foldEmoji(item.name)
        };
        entries.push(entry);
        allEntries.push(entry);
      });
      section.appendChild(grid);
      wrap.appendChild(section);
      var group = { section: section, grid: grid, entries: entries, base: entries.slice(), isRecent: !!isRecent, sorted: false };
      groups.push(group);
      return group;
    }
    function removeRecentEntries(ch) {
      if (!recentGroup) return;
      recentGroup.entries.slice().forEach(function (entry) {
        if (ch !== undefined && entry.item.ch !== ch) return;
        var ei = recentGroup.entries.indexOf(entry);
        if (ei >= 0) recentGroup.entries.splice(ei, 1);
        var ai = allEntries.indexOf(entry);
        if (ai >= 0) allEntries.splice(ai, 1);
        if (entry.button.parentNode) entry.button.parentNode.removeChild(entry.button);
      });
      if (recentGroup.entries.length) return;
      var gi = groups.indexOf(recentGroup);
      if (gi >= 0) groups.splice(gi, 1);
      if (recentGroup.section.parentNode) recentGroup.section.parentNode.removeChild(recentGroup.section);
      recentGroup = null;
      removeMode = false;
    }
    function writeRecents(chars) {
      var list = chars.slice(0, 8);
      memoryRecent = list.slice();
      self._charRecent = memoryRecent;
      if (!store) return;
      try {
        if (list.length) store.setItem(RECENT_KEY, JSON.stringify(list));
        else store.removeItem(RECENT_KEY);
      } catch (err) { /* storage can be disabled */ }
    }
    function clearRecents() {
      var list = recentChars();
      if (!list.length) return;
      undoState = { type: 'clear', list: list.slice() };
      syncUndo();
      removeMode = false;
      writeRecents([]);
      removeRecentEntries();
      filter();
      announce(self.t('emojiCleared'));
      search.focus();
    }
    function rebuildRecent(list) {
      if (recentGroup) {
        var oi = groups.indexOf(recentGroup);
        if (oi >= 0) groups.splice(oi, 1);
        if (recentGroup.section.parentNode) recentGroup.section.parentNode.removeChild(recentGroup.section);
        recentGroup = null;
      }
      if (!list.length) return;
      var group = addGroup(list, self.t('emojiRecent'), true);
      wrap.insertBefore(group.section, head.nextSibling);
      var gi = groups.indexOf(group);
      if (gi >= 0) groups.splice(gi, 1);
      groups.unshift(group);
      recentGroup = group;
    }
    function undoRecents() {
      if (!undoState) return;
      var state = undoState;
      undoState = null;
      syncUndo();
      writeRecents(state.list.slice());
      rebuildRecent(state.list.map(recentItem).filter(Boolean));
      filter();
      search.focus();
    }
    function removeRecent(ch) {
      var before = recentChars();
      var idx = before.indexOf(ch);
      if (idx < 0) return;
      var entry = recentGroup && recentGroup.entries.filter(function (e) { return e.item.ch === ch; })[0];
      var name = entry ? entry.item.name : ch;
      undoState = { type: 'remove', list: before.slice(), index: idx };
      syncUndo();
      writeRecents(before.filter(function (item) { return item !== ch; }));
      removeRecentEntries(ch);
      filter();
      announce(self.t('emojiRemoved', { name: name }));
      var remaining = recentGroup ? recentGroup.entries : [];
      if (remaining.length && !remaining[0].button.hidden) {
        var target = remaining[Math.min(idx, remaining.length - 1)];
        target.button.tabIndex = 0;
        target.button.focus();
      } else if (!remaining.length) {
        search.focus();
      }
    }
    function recentChars() {
      if (!store) return memoryRecent.slice(0, 8);
      try {
        var saved = JSON.parse(store.getItem(RECENT_KEY) || '[]');
        return Array.isArray(saved) ? saved.slice(0, 8) : [];
      } catch (err) { return []; }
    }
    function remember(ch) {
      var list = recentChars().filter(function (item) { return item !== ch; });
      list.unshift(ch);
      writeRecents(list);
      undoState = null;
      syncUndo();
      removeMode = false;
    }
    var recent = recentChars().map(recentItem).filter(Boolean);
    if (recent.length) recentGroup = addGroup(recent, this.t('emojiRecent'), true);
    addGroup(emojiItems, this.t('emoji'), false);
    addGroup(specialItems, this.t('specialChars'), false);
    var empty = make('p', { class: 'aurora-chars-empty', role: 'status', text: this.t('emojiNoResults') });
    empty.hidden = true;
    wrap.appendChild(empty);
    function updateTabs(group) {
      var first = null;
      group.entries.forEach(function (entry) {
        entry.button.tabIndex = -1;
        if (!first && !group.section.hidden && !entry.button.hidden) first = entry.button;
      });
      if (first) first.tabIndex = 0;
    }
    function scoreEntry(entry, q, tokens) {
      var hay = entry.hay;
      for (var i = 0; i < tokens.length; i++) if (hay.indexOf(tokens[i]) < 0) return -1;
      var name = entry.foldName;
      if (name === q) return 0;
      if (name.indexOf(q) === 0) return 1;
      var words = name.split(/[^a-z0-9]+/);
      var wordPrefix = tokens.every(function (t) {
        return words.some(function (w) { return w && w.indexOf(t) === 0; });
      });
      if (wordPrefix) return 2;
      var inName = true;
      for (var k = 0; k < tokens.length; k++) if (name.indexOf(tokens[k]) < 0) { inName = false; break; }
      if (inName) return 3;
      if (name.indexOf(tokens[0]) >= 0) return 4;
      return 5;
    }
    function setMeta() {
      var show = !!(countEl.textContent || !undoClear.hidden);
      if (metaRow.hidden === !show) return;
      metaRow.hidden = !show;
      syncHead();
    }
    function filter() {
      var q = foldEmojiQuery(search.value);
      var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      var searching = tokens.length > 0;
      var catOnly = !searching && activeCat !== 'all';
      var filtering = searching || catOnly;
      var shown = 0;
      groups.forEach(function (group) {
        var visible = 0;
        if (!group.isRecent && !searching && group.sorted) {
          group.entries.length = 0;
          group.base.forEach(function (entry) {
            group.entries.push(entry);
            if (entry.button.parentNode === group.grid) group.grid.appendChild(entry.button);
          });
          group.sorted = false;
        }
        var rows = group.entries.map(function (entry) {
          var score = 0;
          var match = false;
          if (group.isRecent) match = !filtering;
          else if (searching) { score = scoreEntry(entry, q, tokens); match = score >= 0; }
          else if (catOnly) match = entry.item.cat === activeCat;
          else match = true;
          return { entry: entry, score: score, orig: entry.order, match: match };
        });
        if (searching) {
          rows.sort(function (a, b) {
            if (a.match !== b.match) return a.match ? -1 : 1;
            return a.score - b.score || a.orig - b.orig;
          });
          group.entries.length = 0;
        }
        rows.forEach(function (row) {
          if (searching) {
            group.entries.push(row.entry);
            if (row.entry.button.parentNode === group.grid) group.grid.appendChild(row.entry.button);
          }
          row.entry.button.hidden = !row.match;
          if (row.match) visible++;
        });
        if (searching) group.sorted = true;
        group.section.hidden = group.isRecent ? (filtering || !group.entries.length) : !visible;
        if (!group.isRecent) shown += visible;
        updateTabs(group);
      });
      empty.hidden = shown > 0;
      countEl.textContent = filtering ? self.t(shown === 1 ? 'matchOne' : 'matches', { n: shown }) : '';
      setMeta();
    }
    function visibleGroups() {
      var list = [];
      groups.forEach(function (group) {
        if (group.section.hidden) return;
        var buttons = [];
        group.entries.forEach(function (entry) {
          if (!entry.button.hidden) buttons.push(entry.button);
        });
        if (!buttons.length) return;
        var cols = 8;
        try {
          var tracks = (window.getComputedStyle(group.grid).gridTemplateColumns || '').trim().split(/\s+/).filter(Boolean);
          if (tracks.length) cols = tracks.length;
        } catch (err) { /* default to the wide grid */ }
        list.push({ buttons: buttons, cols: cols });
      });
      return list;
    }
    function firstButton() {
      var list = visibleGroups();
      return list.length ? list[0].buttons[0] : null;
    }
    function setTabStop(list, button) {
      list.buttons.forEach(function (b) { b.tabIndex = b === button ? 0 : -1; });
    }
    search.addEventListener('input', function () {
      if (activeCat !== 'all' && search.value.trim()) {
        activeCat = 'all';
        catButtons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-cat') === 'all' ? 'true' : 'false'); });
      }
      filter();
    });
    wrap.addEventListener('keydown', function (event) {
      if (event.target === search) {
        if (event.key === 'Enter') {
          var pick = firstButton();
          if (pick) { event.preventDefault(); pick.click(); }
          return;
        }
        if (event.key === 'Escape' && search.value) {
          event.preventDefault();
          search.value = '';
          filter();
          return;
        }
        if (event.key === 'ArrowDown') {
          var first = firstButton();
          if (first) { event.preventDefault(); first.focus(); }
        } else if (event.key === 'ArrowUp') {
          var listsUp = visibleGroups();
          var lastGroup = listsUp.length ? listsUp[listsUp.length - 1] : null;
          if (lastGroup && lastGroup.buttons.length) {
            event.preventDefault();
            var lastBtn = lastGroup.buttons[lastGroup.buttons.length - 1];
            setTabStop(lastGroup, lastBtn);
            lastBtn.focus();
          }
        }
        return;
      }
      var button = event.target && event.target.closest ? event.target.closest('.aurora-char') : null;
      if (!button) return;
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
        event.preventDefault();
        search.value += event.key;
        search.focus();
        filter();
        return;
      }
      if (event.key === 'Delete') {
        var deleting = null;
        allEntries.forEach(function (en) { if (!deleting && en.button === button && en.isRecentEntry) deleting = en; });
        if (deleting) {
          event.preventDefault();
          removeRecent(deleting.item.ch);
          return;
        }
      }
      var lists = visibleGroups();
      var gi = -1, index = -1;
      for (var g = 0; g < lists.length; g++) {
        var at = lists[g].buttons.indexOf(button);
        if (at >= 0) { gi = g; index = at; break; }
      }
      if (gi < 0) return;
      var current = lists[gi];
      var buttons = current.buttons;
      var cols = current.cols;
      var targetGroup = current;
      var next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % buttons.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
      else if (event.key === 'ArrowDown') {
        if (index + cols < buttons.length) next = index + cols;
        else if (lists[gi + 1]) {
          targetGroup = lists[gi + 1];
          next = Math.min(index % cols, targetGroup.buttons.length - 1);
        } else next = -1;
      } else if (event.key === 'ArrowUp') {
        if (index - cols >= 0) next = index - cols;
        else if (lists[gi - 1]) {
          var above = lists[gi - 1];
          targetGroup = above;
          var rowStart = Math.floor((above.buttons.length - 1) / above.cols) * above.cols;
          next = Math.min(rowStart + (index % cols), above.buttons.length - 1);
        } else {
          event.preventDefault();
          search.focus();
          return;
        }
      } else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = buttons.length - 1;
      else return;
      event.preventDefault();
      if (next < 0) return;
      var target = targetGroup.buttons[next];
      if (target === button) return;
      if (targetGroup !== current) setTabStop(current, buttons[0]);
      setTabStop(targetGroup, target);
      target.focus();
    });
    filter();
    return wrap;
  };

  /** Inserts plain text at the caret (as a text node, never as HTML). */
  P.insertText = function (text) {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    if (!r) { this.editable.appendChild(document.createTextNode(text)); this.afterEdit(); return; }
    r.deleteContents();
    var node = document.createTextNode(text);
    r.insertNode(node);
    var after = document.createRange();
    after.setStartAfter(node); after.collapse(true);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(after);
    this.afterEdit();
  };

  function enclosing(node, name, stop) {
    var n = node.parentNode;
    while (n && n !== stop) { if (n.nodeName === name) return n; n = n.parentNode; }
    return null;
  }

  /** Selects the contents of a node (keeps the editor's selection on the block we just made). */
  function selectNode(node) {
    var r = document.createRange();
    r.selectNodeContents(node);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /** Puts the caret at the start of an element. */
  P._placeCaret = function (el) {
    var r = document.createRange();
    r.selectNodeContents(el); r.collapse(true);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  };

  AuroraDocs.escapeText = escapeText;
  AuroraDocs.loadChunk = loadChunk;
  AuroraDocs.triggerQuery = triggerQuery;
  AuroraDocs.EXTRA_FEATURES = EXTRA_FEATURES;
})(window.AuroraDocs);


/* ===== aurora-field.js ===== */
/* Shared form-field helper for the template and snippet forms.
 *
 * A placeholder name picks the input type:
 *   {{date}}       a date picker        value: YYYY-MM-DD
 *   {{date_time}}  a date-and-time picker value: YYYY-MM-DD HH:MM
 *   anything else  a text box
 *
 * The browser's own picker is used, so there is no date library to load. The value is read
 * back as text and escaped like any other field, so it is safe in the saved HTML.
 *
 * Exposes AuroraFields.build(name, labelText) -> { label, input }, and
 * AuroraFields.valueOf(input) -> the value in the stored format.
 */
(function (global) {
  'use strict';

  var DATE_NAMES = { date: 'date' };
  var DATETIME_NAMES = { date_time: 'datetime-local' };

  // Date formats offered in the dropdown. The picker always reads YYYY-MM-DD; the chosen format is
  // applied when the value is stored. The first entry is the default.
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  var FORMATS = {
    'month-name': { label: '14 November 2026', fmt: function (y, m, d) { return d + ' ' + MONTHS[m - 1] + ' ' + y; } },
    'day-first':  { label: '14/11/2026', fmt: function (y, m, d) { return pad(d) + '/' + pad(m) + '/' + y; } },
    'iso':        { label: '2026-11-14', fmt: function (y, m, d) { return y + '-' + pad(m) + '-' + pad(d); } }
  };
  var DEFAULT_FORMAT = 'month-name';

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Turn a picker value (YYYY-MM-DD, optional " HH:MM") into the chosen format. Empty stays empty.
  function formatDate(value, formatKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?$/.exec(value || '');
    if (!m) return value || '';
    var f = FORMATS[formatKey] || FORMATS[DEFAULT_FORMAT];
    var date = f.fmt(Number(m[1]), Number(m[2]), Number(m[3]));
    return m[4] ? date + ' ' + m[4] + ':' + m[5] : date;
  }

  // The native datetime-local control reports "YYYY-MM-DDTHH:MM"; store it as "YYYY-MM-DD HH:MM".
  // Date-only and date-time inputs then go through the chosen format.
  function valueOf(input) {
    var v = input.value || '';
    if (input.type === 'datetime-local') v = v.replace('T', ' ');
    if (input.type === 'date' || input.type === 'datetime-local') {
      var sel = input.parentNode && input.parentNode.querySelector('select[data-date-format]');
      return formatDate(v, sel ? sel.value : DEFAULT_FORMAT);
    }
    return v;
  }

  // Build the label and input for one placeholder. The caller places them in its own form.
  function build(name, labelText) {
    var input;
    var label = document.createElement('label');
    label.className = 'aurora-field';
    var span = document.createElement('span');
    span.textContent = labelText;
    label.appendChild(span);
    if (Object.prototype.hasOwnProperty.call(DATE_NAMES, name)) {
      input = document.createElement('input');
      input.type = 'date';
    } else if (Object.prototype.hasOwnProperty.call(DATETIME_NAMES, name)) {
      input = document.createElement('input');
      input.type = 'datetime-local';
    } else {
      input = document.createElement('input');
      input.type = 'text';
    }
    input.setAttribute('data-placeholder', name);
    input.setAttribute('aria-label', labelText);
    // The picker and its format dropdown share one container, so the field grid sees two children
    // (label text and control) and the pair stays on one row.
    var control = document.createElement('span');
    control.className = 'aurora-field-control';
    control.appendChild(input);
    label.appendChild(control);
    // Date and date-time fields get a format dropdown beside the picker.
    if (input.type === 'date' || input.type === 'datetime-local') {
      var sel = document.createElement('select');
      sel.setAttribute('data-date-format', '');
      sel.setAttribute('aria-label', labelText + ' format');
      Object.keys(FORMATS).forEach(function (key) {
        var o = document.createElement('option');
        o.value = key;
        o.textContent = FORMATS[key].label;
        if (key === DEFAULT_FORMAT) o.selected = true;
        sel.appendChild(o);
      });
      control.appendChild(sel);
    }
    return { label: label, input: input };
  }

  global.AuroraFields = { build: build, valueOf: valueOf, formats: FORMATS, formatDate: formatDate };
})(window);


/* ===== aurora-diff.js ===== */
/* Word-level diff for revisions. Compares two pieces of editor HTML by their text, word by word,
 * and returns a list of segments: { type: 'same' | 'add' | 'del', text }.
 *
 * The output is plain data. Render it with textContent (never innerHTML), so a revision's
 * contents can never run as markup when it is shown.
 *
 * The diff compares text only. A change that is only formatting (bold, italic, a link's
 * address) is not shown, because the words are the same. Use the revision itself to
 * see those.
 *
 * AuroraDocs.diffHTML(oldHTML, newHTML) -> { segments, added, removed }
 */
(function (AuroraDocs) {
  'use strict';

  /** Plain text of an HTML string, with block boundaries kept as spaces. */
  function textOf(html) {
    // Parsed in an inert document, so no script or image runs while we read the text.
    var doc = document.implementation.createHTMLDocument('');
    var markup = String(html || '');
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(doc.body, markup);
    else if (AuroraDocs && typeof AuroraDocs.html === 'function') doc.body.innerHTML = AuroraDocs.html(markup);
    else doc.body.innerHTML = markup;
    var out = [];
    (function walk(node) {
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) out.push(n.nodeValue);
        else if (n.nodeType === 1) {
          var tag = n.nodeName;
          if (tag === 'SCRIPT' || tag === 'STYLE') continue;
          var block = /^(P|LI|H[1-6]|DIV|BLOCKQUOTE|PRE|TR|TD|TH|TABLE|SECTION|UL|OL)$/.test(tag);
          if (block) out.push(' ');
          walk(n);
          if (block) out.push(' ');
        }
      }
    })(doc.body);
    return out.join('').replace(/\s+/g, ' ').trim();
  }

  /** Longest-common-subsequence over word arrays. Fine for documents up to a few thousand words. */
  function lcsTable(a, b) {
    var n = a.length, m = b.length;
    var rows = [];
    for (var i = 0; i <= n; i++) rows.push(new Array(m + 1).fill(0));
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        rows[i][j] = a[i] === b[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
      }
    }
    return rows;
  }

  function diffWords(a, b) {
    // Very large inputs fall back to a whole-text replacement rather than a huge table.
    if (a.length * b.length > 4000000) {
      return [{ type: 'del', text: a.join(' ') }, { type: 'add', text: b.join(' ') }];
    }
    var rows = lcsTable(a, b);
    var out = [], i = 0, j = 0;
    function push(type, text) {
      var last = out[out.length - 1];
      if (last && last.type === type) last.text += ' ' + text;
      else out.push({ type: type, text: text });
    }
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
      else if (rows[i + 1][j] >= rows[i][j + 1]) { push('del', a[i]); i++; }
      else { push('add', b[j]); j++; }
    }
    while (i < a.length) { push('del', a[i++]); }
    while (j < b.length) { push('add', b[j++]); }
    return out;
  }

  AuroraDocs.diffHTML = function (oldHTML, newHTML) {
    var a = textOf(oldHTML).split(' ').filter(Boolean);
    var b = textOf(newHTML).split(' ').filter(Boolean);
    var segments = diffWords(a, b);
    var added = 0, removed = 0;
    segments.forEach(function (s) {
      var count = s.text.split(' ').length;
      if (s.type === 'add') added += count;
      if (s.type === 'del') removed += count;
    });
    return { segments: segments, added: added, removed: removed };
  };
})(window.AuroraDocs);


/* CommonJS: require('auroradocs') returns the constructor. */
if (typeof module === 'object' && module && module.exports) {
  module.exports = (typeof window !== 'undefined' ? window : globalThis).AuroraDocs;
  module.exports.default = module.exports;
  module.exports.AuroraDocs = module.exports;
}
