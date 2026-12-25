precision highp float;
uniform vec2 resolution;
uniform vec2 center;
uniform vec2 subsolar;
uniform float radius;
uniform vec2 rotation;
uniform sampler2D ground;
uniform sampler2D lights;
uniform sampler2D clouds;
uniform float cover;
uniform sampler2D surface;
uniform int thematic;
uniform int mode;
uniform int flatView;
uniform vec3 tint;
const float pi=3.14159265;
void main(){
  vec2 p=(gl_FragCoord.xy-center)/radius;
  bool flatMap=flatView==1;
  float d=flatMap?0.:length(p);
  float k=flatMap?0.:dot(p/max(.001,d),vec2(-.78,.625));
  float sun=mode==4?0.:pow(max(0.,k),240.);
  float bright=.56+.44*k;
  if (d>1.){
    float f=(d-1.)*min(radius/resolution.y,.54)*2.5;
    float opacity=exp(-f*130.)*.72+exp(-f*36.)*.46+exp(-f*14.)*.18;
    vec3 glow=mix(vec3(.015,.22,.62),vec3(.1,.53,1.),exp(-f*38.));
    glow=mix(glow,tint*1.2,step(.1,length(tint))*.72);
    glow+=sun*vec3(1.7,.92,.38)*exp(-f*20.);
    gl_FragColor=vec4(glow,min(1.,opacity*(.48+bright)+sun*exp(-f*20.)*.55));
    return;
  }
  float z=sqrt(max(0.,1.-d*d));
  float c=cos(rotation.y), s=sin(rotation.y);
  float lat=asin(clamp(p.y*c+z*s,-1.,1.));
  float lon=atan(p.x,z*c-p.y*s)+rotation.x;
  if(flatMap){
    lat=p.y*pi+rotation.y;
    lon=p.x*pi+rotation.x;
    if(abs(lat)>pi*.5||abs(p.x)>1.)discard;
  }
  vec2 uv=vec2(.5+lon/(2.*pi),.5-lat/pi);
  // Keep mip derivatives continuous across the antimeridian.
  float bias=abs(abs(lon-rotation.x)-pi)<.04 ? -14. : -.63;
  vec3 land=texture2D(ground,uv,bias).rgb;
  vec3 night=texture2D(lights,uv).rgb;
  float cloud=texture2D(clouds,uv,bias).r*cover;
  float light=dot(vec3(p,z),normalize(vec3(-.74,.55,.44)));
  if(mode==5)light=sin(lat)*sin(subsolar.y)+cos(lat)*cos(subsolar.y)*cos(lon-subsolar.x);
  float day=mode==5?smoothstep(-.13,.06,light):smoothstep(-.32,.50,light);
  float ocean=smoothstep(.035,.14,land.b-land.r);
  land=mix(land*vec3(1.02,.96,.87),land*vec3(.29,.52,.58)+vec3(.002,.02,.056),ocean);
  land=mix(vec3(dot(land,vec3(.3,.6,.1))),land,1.18);
  if(mode==1)day=0.;
  if(mode==2)day=1.;
  vec3 color=land*(.11+day*(.67+.34*max(0.,light)))+vec3(.002,.016,.055);

  vec3 cities=max(vec3(0.),night-vec3(.025,.035,.055))*vec3(1.85,1.40,.88);
  color+=cities*(mode==2?0.:mode==1?1.2:2.1*(1.-smoothstep(.07,.96,light)));
  color=mix(color,vec3(.95,.98,1.)*(.14+day*.79),min(1.,cloud*1.07));
  if(mode==3){
    float terrain=dot(land,vec3(.29,.61,.10));
    vec3 relief=vec3(.036,.19,.21)*(.52+terrain);
    vec2 axis=vec2(lon,lat)*18./pi;
    vec2 cell=abs(fract(axis+.5)-.5);
    float grid=1.-smoothstep(.003,.014,min(cell.x,cell.y));
    color=mix(relief,vec3(.008,.04,.105),ocean);
    color+=vec3(.10,.74,.74)*grid*.34+vec3(.35,1.,.78)*night.r*1.85;
    color+=vec3(.06,.14,.13)*smoothstep(.15,.8,terrain);
  }
  if(mode==4){
    vec4 mask=texture2D(surface,vec2(fract(uv.x),uv.y));
    float border=thematic==3?max(0.,mask.r-.04):0.;
    float terrain=dot(land,vec3(.29,.61,.10));
    float dry=thematic==3?mask.a:1.-ocean;
    vec3 rock=vec3(.065,.088,.14)+vec3(.25,.21,.176)*terrain;
    color=mix(vec3(.003,.032,.075)+night*.28,rock,dry);
    color+=vec3(.95,.72,.39)*border*.54;
    float pool = texture2D(lights,uv,1.15).r;
    float gold=pow(max(0.,night.r-.035),1.06)*2.6+max(0.,pool-.035)*3.;
    color+=vec3(min(1.22,gold),min(.89,gold*.72),min(.48,gold*.24));
    color+=cloud*vec3(.095,.129,.19)*(.4+.6*bright);
    color+=vec3(.025,.084,.17)*(1.-z);
  }
  if(thematic==1||thematic==2){
    vec4 field=texture2D(surface,vec2(fract(uv.x),uv.y));
    float terrain=dot(land,vec3(.29,.61,.10));
    vec3 muted=mix(vec3(.07,.15,.22)*(.65+terrain),vec3(.008,.042,.11),ocean);
    vec3 base=muted+night*0.3+color*.12;
    if(thematic==2)color=base*.58+night*1.5+field.rgb*field.a*1.16;
    else color=mix(base,field.rgb*(.84+terrain*.26)*(.83+.17*z)+color*.08,field.a*.93);
  }
  float fresnel=1.-z;
  color+=vec3(.015,.20,.58)*pow(fresnel,2.6)*(.42+bright);
  color+=vec3(.02,.46,1.)*pow(fresnel,9.)*(.5+bright*1.9);
  color+=vec3(.68,1.,1.)*pow(fresnel,22.)*bright*1.6;
  color+=vec3(1.3,.94,.65)*sun*pow(fresnel,4.);
  if(length(tint)>.1){
    color*=.81+.19*smoothstep(.35,.96,z);
    color+=tint*pow(fresnel,2.)*.76;
  }
  gl_FragColor=vec4(color,1.);
}
