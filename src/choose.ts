import '@fontsource-variable/bricolage-grotesque'
import './choose.css'

// Links to the 2D game's 30-second demo from before this page existed still work.
if (new URLSearchParams(location.search).get('demo') === '1') location.replace('/2d/index.html?demo=1')
