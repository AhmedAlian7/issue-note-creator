import { formatItemText } from "@/lib/item-text";
export { formatItemText } from "@/lib/item-text";
import { z } from "zod";
import {
  asset,
  box,
  englishFonts,
  escape,
  fontFaces,
  noteSchema,
  prepareQr,
  textAt,
} from "../note-template";
import { renderHtmlPdf } from "../html-pdf";

const picture = z
  .string()
  .regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/);
export const englishPictureSchema = noteSchema
  .pick({ customerName: true, number: true, date: true })
  .extend({
    number: noteSchema.shape.number.or(z.literal("0000")),
    lines: z
      .array(
        z.object({
          productNameEn: z.string().trim().min(1),
          printedPieceName: z.string().trim().min(1).nullish(),
          quantity: z.number().positive(),
          recipientName: z.string().trim().nullish(),
          pictures: z.array(picture.nullable()).max(3).nullable(),
        }),
      )
      .min(1),
  });
export type EnglishPictureData = z.input<typeof englishPictureSchema>;
type Line = EnglishPictureData["lines"][number];
const centered = 'text-anchor="middle"';
const bold = 'font-weight="700"';
const ink = "#1a2a39";
const rule = (y: number, lower = false) =>
  box(lower ? 35.28 : 36, y, lower ? 523.68 : 522.96, 0.48, "black");

function heading(note: EnglishPictureData) {
  return `<image href="${asset("assets/logo.png", "image/png")}" x="115.4" y="342.8" width="364.45" height="137.95" opacity=".06"/>
  <image href="${asset("assets/en-logo.png", "image/png")}" x="251.9" y="14.4" width="90.83" height="34.5" preserveAspectRatio="none"/>
  ${textAt(126.98, 91.58, 26.04, "WAREHOUSE ISSUE NOTE", bold + ' letter-spacing="2" textLength="341.36" lengthAdjust="spacingAndGlyphs"')}
  ${rule(106.22)}<g fill="black">
  ${textAt(41.4, 132.38, 15.96, '<tspan font-weight="700">Date</tspan>: ' + note.date)}
  ${textAt(239.45, 132.38, 15.96, '<tspan font-weight="700">No</tspan>: <tspan fill="#ee0000">' + note.number + "</tspan>")}
  ${textAt(409.54, 132.38, 15.96, '<tspan font-weight="700">To</tspan>: ' + escape(note.customerName), 'data-fit="144"')}
  </g>${rule(146.3, true)}`;
}

// Word expands the item column for the extra recipient paragraph. Keep the
// same grid on every sheet, even when only one sheet contains a recipient.
const plain = {
  divider: 215.81,
  item: 144.08,
  picture: 341.88,
  width: 241.2,
  rules: [202.58, 267.89, 333.17, 398.47, 463.87, 529.15, 594.46, 659.74],
  receipt: 694.54,
  signatures: 732.84,
  top: 707.5,
  bottom: 747.63,
};
const addressed = {
  divider: 247.37,
  item: 159.8,
  picture: 357.63,
  width: 209.7,
  rules: [202.58, 268.61, 333.89, 399.19, 464.47, 529.75, 595.06, 660.46],
  receipt: 695.26,
  signatures: 733.56,
  top: 708.1,
  bottom: 748.2,
};
type Grid = typeof plain;

function row(line: Line | undefined, i: number, g: Grid) {
  const cy = (g.rules[i] + g.rules[i + 1] + 0.48) / 2;
  const serial = textAt(
    54.24,
    cy + 4.05,
    11.04,
    String(i + 1).padStart(2, "0"),
    centered,
  );
  if (!line) return serial;
  const pictures = (line.pictures ?? []).filter((uri): uri is string => !!uri);
  const pair = pictures.length > 1;
  const [item, ...rest] = formatItemText(
    line.productNameEn,
    line.printedPieceName ?? null,
    line.recipientName ?? null,
  ).split("\n");
  const recipient = rest.join(" ");
  const label = escape(item);
  const width = g.divider - 72.14 - 10.8;
  return `${serial}
  <g class="item" data-width="${width}" data-y="${cy}" text-anchor="middle">
    ${textAt(g.item, cy, 14.04, label, bold)}
    ${recipient ? textAt(g.item, cy, 14.04, escape(recipient), 'dir="rtl" direction="rtl" unicode-bidi="isolate" lang="ar" font-family="Hacen,CambriaNote" font-weight="700"') : ""}
  </g>
  ${textAt(513.03, cy + (pair ? 5.04 : 5.88), pair ? 14.04 : 15.96, String(line.quantity), centered + " " + bold + ' data-fit="79"')}
  <g class="photos" data-width="${g.width}" data-x="${g.picture}" data-y="${cy}" data-top="${g.rules[i] + 0.48}">
  ${pictures.map((uri) => `<image href="${uri}" preserveAspectRatio="none"/>`).join("")}
  </g>`;
}

function table(lines: Line[], g: Grid) {
  let html = box(36.48, 171.62, 521.4, 30.96, "#465469");
  for (const x of [36, 72.14, g.divider, 467.86, 557.88])
    html += box(x, 171.02, 0.48, g.rules[7] - 171.02 + 0.48, "black");
  for (const y of [171.02, ...g.rules])
    html += box(36, y, 522.36, 0.48, "black");
  const centers = [53.33, g.item, g.picture, 513.03];
  ["No.", "Item", "Picture", "Quantity"].forEach((title, i) => {
    html += textAt(
      centers[i],
      192.98,
      15.96,
      title,
      centered + " " + bold + ' fill="white"',
    );
  });
  for (let i = 0; i < 7; i++) html += row(lines[i], i, g);
  return html;
}

function acknowledgment(g: Grid) {
  return (
    textAt(
      92.78,
      g.receipt,
      12,
      "I acknowledge receipt of the above goods in good condition and complete quantity.",
      'font-family="CambriaItalic" fill="#808080" textLength="409.50" lengthAdjust="spacingAndGlyphs"',
    ) +
    rule(g.top) +
    ["Approved By:", "Warehouse Keeper:", "Driver:"]
      .map((label, i) =>
        textAt(
          [41.4, 194.45, 414.94][i],
          g.signatures,
          14.04,
          label,
          'fill="black"',
        ),
      )
      .join("") +
    rule(g.bottom, true)
  );
}

function footer() {
  return `<g fill="black">
  ${textAt(36, 785.32, 11.04, "Thank you for choosing Italian Home Furniture.", bold + ' textLength="240" lengthAdjust="spacingAndGlyphs"')}
  ${textAt(278.45, 785.32, 11.04, "Visit our showroom or scan the QR code for", 'textLength="203.88" lengthAdjust="spacingAndGlyphs"')}
  ${textAt(36, 798.28, 11.04, "more products.")}
  <a href="https://italianfurniture-eg.com/">
  ${textAt(36, 811.08, 11.04, "italianfurniture-eg.com", bold + ' fill="#467886"')}
  ${box(36, 811.68, 118.7, 0.84, "#467886")}</a>
  ${textAt(156.98, 811.08, 11.04, "| Cairo, Egypt")}
  <image class="qr" href="${asset("assets/QR.jpg", "image/jpeg")}" x="514.4" y="777.64" width="48.05" height="48" preserveAspectRatio="none"/>
  </g>`;
}

// Measure shaped text in the print document. A long name wraps first and
// compresses only if it would otherwise extend past the row.
const layout = `
  function fit(text,width){
    if(text.getComputedTextLength()>width){
      text.setAttribute("textLength",width);
      text.setAttribute("lengthAdjust","spacingAndGlyphs");
    }
  }
  function item(group){
    const {width,y}=group.dataset;
    const [label,recipient]=group.children;
    const words=label.textContent.split(/\\s+/);
    const lines=[];
    const max=recipient?2:3;
    let line="";
    for(const word of words){
      label.textContent=line+" "+word;
      if(line && lines.length<max-1 && label.getComputedTextLength()>Number(width)){
        lines.push(line);
        line=word;
      } else line=label.textContent.trim();
    }
    lines.push(line);
    const baseline=Number(y)+5.13-(lines.length-1)*8.2-(recipient?10.44:0);
    lines.forEach((content,i)=>{
      const node=label.cloneNode();
      node.setAttribute("x",Number(label.getAttribute("x"))+.17);
      node.textContent=content;
      node.setAttribute("y",baseline+i*16.4);
      group.insertBefore(node,label);
      fit(node,Number(width));
    });
    label.remove();
    if(recipient){
      recipient.setAttribute("y",baseline+(lines.length-1)*16.4+18.48);
      fit(recipient,Number(width));
    }
  }
  async function photos(group){
    const frames=await Promise.all(Array.from(group.children,async node=>{
      const img=new Image();
      img.src=node.getAttribute("href");
      try{await img.decode()}catch{node.remove();return null}
      // Cloudinary returns two device pixels per CSS pixel.
      const header=atob(img.src.split(",")[1].slice(0,32));
      const jfif=header.slice(6,10)==="JFIF"&&header.charCodeAt(13)===1;
      const dpi=i=>jfif?Math.max(192,header.charCodeAt(i)*256+header.charCodeAt(i+1)):192;
      // Inline groups preserve aspect ratio. Individually placed Word
      // drawings can carry separate horizontal and vertical resolutions.
      const density=group.childElementCount>1?(dpi(14)+dpi(16))/2:0;
      const h=img.height*72/(density||dpi(16)),w=img.width*72/(density||dpi(14));
      const scale=Math.min(1,64.8/h);
      return {node,w:w*scale,h:h*scale};
    }));
    const visible=frames.filter(Boolean);
    if(!visible.length)return;
    const total=visible.reduce((sum,f)=>sum+f.w,0);
    const scale=Math.min(1,Number(group.dataset.width)/total);
    let x=Number(group.dataset.x)+(visible.length>1 ? .1 : 0)-total*scale/2;
    const multi=visible.length>1;
    const bottom=Number(group.dataset.top)+Math.max(...visible.map(f=>f.h*scale));
    for(const {node,w,h} of visible){
      const height=h*scale;
      const frameHeight=Math.min(64.8, Math.ceil(height/.75)*.75);
      node.setAttribute("x",multi?x:Math.round(x/.75)*.75);
      node.setAttribute("y",multi?bottom-h*scale:Math.max(Number(group.dataset.top),Number(group.dataset.y)-frameHeight/2-.04));
      node.setAttribute("width",w*scale);
      node.setAttribute("height",h*scale);
      x+=w*scale;
    }
  }
  window.printImagesReady=(async()=>{
    await document.fonts.ready;
    for(const node of document.querySelectorAll("[data-fit]"))fit(node,Number(node.dataset.fit));
    document.querySelectorAll(".item").forEach(item);
    await Promise.all(Array.from(document.querySelectorAll(".photos"),photos));
    ${prepareQr}
  })();`;

function html(note: EnglishPictureData, inline: boolean) {
  const g = note.lines.some((line) => line.recipientName) ? addressed : plain;
  const pages = Math.ceil(note.lines.length / 7);
  return `<!doctype html><html lang="en" dir="ltr"><meta charset="utf-8"><style>
    ${fontFaces(englishFonts, inline)}
    @page{size:595.32pt 841.92pt;margin:0}*{margin:0;padding:0}
    text{text-rendering:geometricPrecision}
    section{width:595.32pt;break-after:page}section:last-child{break-after:auto}
    svg{display:block;width:100%;height:841.92pt}
  </style><body>${Array.from(
    { length: pages },
    (_, i) => `
    <section><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595.32 841.92" fill="${ink}" font-family="CambriaNote,Hacen">
    ${heading(note)}${table(note.lines.slice(i * 7, i * 7 + 7), g)}
    ${i === pages - 1 ? acknowledgment(g) : ""}${footer()}
    </svg></section>`,
  ).join("")}<script>${layout}</script></body></html>`;
}

export async function renderEnglishPicturePdf(
  data: EnglishPictureData,
): Promise<Buffer> {
  const note = englishPictureSchema.parse(data);
  return renderHtmlPdf((inline) => html(note, inline));
}
