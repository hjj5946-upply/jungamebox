import {heroes} from "./heroes.mjs";
export default heroes.map((scene,i)=>({name:"hero"+i,scene,w:448,view:[0,1.12,1.5,0]}));
