import type { APIRoute } from 'astro';
import { createCanvas, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas';
import { resolve } from 'node:path';

GlobalFonts.registerFromPath(resolve('scripts/fonts/NotoSansTC-Bold.otf'), 'Game Bold');
GlobalFonts.registerFromPath(resolve('scripts/fonts/NotoSansTC-Regular.otf'), 'Game Regular');

function rounded(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

export const GET: APIRoute = async () => {
  const canvas = createCanvas(1200, 630);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5f0e5';
  ctx.fillRect(0, 0, 1200, 630);
  rounded(ctx, 36, 38, 1128, 560, 30, '#e4d9bf');
  rounded(ctx, 36, 30, 1128, 560, 30, '#224b3b');

  const glow = ctx.createRadialGradient(1050, 140, 20, 1050, 140, 550);
  glow.addColorStop(0, 'rgba(118,166,117,.18)');
  glow.addColorStop(1, 'rgba(118,166,117,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(36, 30, 1128, 560);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8bd6d';
  ctx.font = 'bold 24px "Game Bold"';
  ctx.fillText('發光的店家', 88, 104);

  ctx.fillStyle = '#fff8e9';
  ctx.font = 'bold 91px "Game Bold"';
  ctx.fillText('憲在台南', 84, 233);
  ctx.fillStyle = '#efc06d';
  ctx.font = 'bold 54px "Game Bold"';
  ctx.fillText('美食轉轉樂', 88, 329);

  ctx.font = '30px "Game Regular"';
  ctx.fillStyle = '#e6ebdc';
  ctx.fillText('今天吃什麼？轉一下，找靈感。', 89, 410);

  rounded(ctx, 88, 476, 190, 48, 24, '#ebbd68');
  ctx.fillStyle = '#244937';
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px "Game Bold"';
  ctx.fillText('轉出下一餐', 183, 500);
  ctx.textAlign = 'left';

  // A simplified slot-machine motif echoes the actual game, without a lever.
  rounded(ctx, 737, 139, 360, 352, 27, '#18372a');
  rounded(ctx, 737, 132, 360, 352, 27, '#32644c');
  ctx.fillStyle = '#f0d497';
  ctx.font = 'bold 25px "Game Bold"';
  ctx.textAlign = 'center';
  ctx.fillText('美食轉轉樂', 917, 178);

  rounded(ctx, 766, 211, 302, 166, 15, '#d4a75d');
  rounded(ctx, 772, 217, 290, 154, 11, '#183c2e');
  rounded(ctx, 781, 226, 70, 136, 7, '#ebe8da');
  rounded(ctx, 858, 226, 118, 136, 7, '#fffaf0');
  rounded(ctx, 983, 226, 70, 136, 7, '#ebe8da');

  ctx.fillStyle = '#a36d43';
  ctx.font = 'bold 26px "Game Bold"';
  ctx.fillText('麵', 816, 294);
  ctx.fillText('飯', 1018, 294);
  ctx.fillStyle = '#b17b47';
  ctx.font = '22px "Game Regular"';
  ctx.fillText('下一站', 917, 272);
  ctx.fillStyle = '#254c3b';
  ctx.font = 'bold 32px "Game Bold"';
  ctx.fillText('美味', 917, 315);

  rounded(ctx, 849, 408, 136, 42, 21, '#eab960');
  ctx.fillStyle = '#254c3b';
  ctx.font = 'bold 20px "Game Bold"';
  ctx.fillText('轉一下', 917, 429);

  const bytes = await canvas.encode('png');
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } });
};
