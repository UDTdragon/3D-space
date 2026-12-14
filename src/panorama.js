import * as T from 'three';
import {artworks} from './data';

// Project each capture onto the gallery's walls, ceiling and floor. Both captures
// then share the same perspective as the frames while the camera travels.
export function createPanorama(){
 const uniforms={
  spots:{value:artworks.map(a=>new T.Vector3(...a.position))},
  previous:{value:null},next:{value:null},blend:{value:0},
  origin:{value:new T.Vector3()},destination:{value:new T.Vector3()},
 };
 const material=new T.ShaderMaterial({
  uniforms,side:T.BackSide,defines:{ART_COUNT:artworks.length},
  vertexShader:`
   varying vec3 world;
   void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
  fragmentShader:`
   uniform samplerCube previous,next;
   uniform vec3 origin,destination;
   uniform float blend;
   uniform vec3 spots[ART_COUNT];
   varying vec3 world;
   void main(){
    vec3 flip=vec3(-1.,1.,1.);
    float floorMask=(1.-smoothstep(.0,.015,world.y))*(1.-smoothstep(2.6,3.9,world.x));
    vec3 color=textureCube(previous,(world-origin)*flip).rgb;
    if(blend>0.) color=mix(color,textureCube(next,(world-destination)*flip).rgb,blend);
    // Warm plaster, cool skylight in shaded stone and bright patches of sun.
    float sun=smoothstep(.40,.73,color.g);
    vec3 shade=mix(vec3(1.045,.98,.955),vec3(.89,.925,1.04),floorMask);
    color*=mix(shade,vec3(1.26,1.17,1.11),sun);
    if(world.x>3.98 || world.z < -8.98){
     for(int i=0;i<ART_COUNT;i++){
      vec3 delta=world-spots[i]-vec3(0.,.87,0.);
      delta.y*=1.35;
      color+=vec3(.27,.24,.21)*exp(-1.9*dot(delta,delta));
     }
    }
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
   }`,
 });
 const shell=new T.Mesh(new T.BoxGeometry(8,4.8,18),material);
 shell.position.y=2.4;
 shell.visible=false;
 return shell;
}
