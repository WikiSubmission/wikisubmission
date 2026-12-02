/**
 * The way the reader last reached the page, kept on the root as `data-input`: `pointer` after a
 * press (a mouse, a finger, a pen), `keyboard` after a key. The focus ring shows for the keyboard
 * alone (`styles.css`), so a menu or a sheet that moves the focus into itself as it opens draws no
 * ring for a press, as Safari would, since it counts that move as the keyboard's. Run before the
 * page is painted; a key held with a press (Shift to select) is a press's.
 */
export const INPUT_SCRIPT = `(()=>{var r=document.documentElement;var set=function(v){if(r.dataset.input!==v)r.dataset.input=v};addEventListener("pointerdown",function(){set("pointer")},true);addEventListener("keydown",function(e){if(e.key!=="Shift"&&e.key!=="Meta"&&e.key!=="Control"&&e.key!=="Alt")set("keyboard")},true)})()`;
