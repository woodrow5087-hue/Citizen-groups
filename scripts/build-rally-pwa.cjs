'use strict';
// Deterministic, dependency-free PNG build for the approved Citizen mark.
// The source is the repository's existing indexed 180px Apple icon. Only
// its white flag silhouette is reused; graphite/red is Rally One's identity.
// Constrained decoder rejects unexpected formats instead of silently changing
// branding. The git-archive publication test deliberately has no node_modules.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function decodeMark(png){
 if(!png.subarray(0,8).equals(signature))throw Error('Invalid approved icon source');
 let w,h,palette,alpha,data=[];
 for(let i=8;i+12<=png.length;){
  const n=png.readUInt32BE(i),kind=png.toString('ascii',i+4,i+8),v=png.subarray(i+8,i+8+n);
  if(v.length!==n||i+12+n>png.length)throw Error('Truncated approved icon');
  if(kind==='IHDR'){
   w=v.readUInt32BE(0);h=v.readUInt32BE(4);
   if(w!==180||h!==180||v[8]!==8||v[9]!==3||v[10]||v[11]||v[12])throw Error('Unsupported approved icon format');
  }else if(kind==='PLTE')palette=v;else if(kind==='tRNS')alpha=v;else if(kind==='IDAT')data.push(v);
  i+=12+n;if(kind==='IEND')break;
 }
 if(!palette||!w||!data.length)throw Error('Approved icon missing palette or pixels');
 const raw=zlib.inflateSync(Buffer.concat(data));
 if(raw.length!==(w+1)*h)throw Error('Unexpected approved icon rows');
 const pixels=Buffer.alloc(w*h),mask=Buffer.alloc(w*h);
 const paeth=(a,b,c)=>{const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c;};
 let x0=w,y0=h,x1=-1,y1=-1;
 for(let y=0;y<h;y++){
  const filter=raw[y*(w+1)];if(filter>4)throw Error('Unsupported PNG filter');
  for(let x=0;x<w;x++){
   const i=y*w+x,a=x?pixels[i-1]:0,b=y?pixels[i-w]:0,c=x&&y?pixels[i-w-1]:0;
   const index=(raw[y*(w+1)+x+1]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;
   pixels[i]=index;
   if(index*3+2>=palette.length)throw Error('Invalid icon palette index');
   // Green/blue isolate the white flag from its red background.
   const value=Math.round(Math.min(palette[index*3+1],palette[index*3+2])*(alpha?.[index]??255)/255);
   mask[i]=value;
   if(value>=128){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  }
 }
 if(x1-x0<40||y1-y0<40)throw Error('Approved flag silhouette unavailable');
 return {w,h,mask,x0,y0,x1,y1};
}
function chunk(name,data){
 const type=Buffer.from(name),bytes=Buffer.concat([type,data]);let crc=0xffffffff;
 for(const byte of bytes){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length,0);bytes.copy(out,4);out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);return out;
}
function icon(mark,size){
 const {w,h,mask,x0,y0,x1,y1}=mark;
 const span=Math.max(x1-x0+1,y1-y0+1),scale=size*.57/span;
 const cx=(x0+x1)/2,cy=(y0+y1)/2;
 const sample=(x,y)=>x>=0&&x<w&&y>=0&&y<h?mask[y*w+x]/255:0;
 const raw=Buffer.alloc((size*3+1)*size),bg=[32,33,36],fg=[227,0,43];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const sx=(x-(size-1)/2)/scale+cx,sy=(y-(size-1)/2)/scale+cy;
  const a=Math.floor(sx),b=Math.floor(sy),u=sx-a,v=sy-b;
  const opacity=(sample(a,b)*(1-u)+sample(a+1,b)*u)*(1-v)+(sample(a,b+1)*(1-u)+sample(a+1,b+1)*u)*v;
  const i=y*(size*3+1)+1+x*3;
  for(let c=0;c<3;c++)raw[i+c]=Math.round(bg[c]+(fg[c]-bg[c])*opacity);
 }
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(size,0);hdr.writeUInt32BE(size,4);hdr[8]=8;hdr[9]=2;
 return Buffer.concat([signature,chunk('IHDR',hdr),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
function buildIcons(root,out){
 const mark=decodeMark(fs.readFileSync(path.join(root,'assets/apple-touch-icon.png')));
 const target=path.join(out,'foundation2','pwa');fs.mkdirSync(target,{recursive:true});
 for(const size of [180,192,512])fs.writeFileSync(path.join(target,'icon-'+size+'.png'),icon(mark,size));
}
module.exports={buildIcons};
