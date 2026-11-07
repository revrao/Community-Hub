import { imageRegistry, isDisplayApproved } from "@/lib/image-registry";
import { categoryForType } from "@/lib/categories";
export const metadata = { title: "Photo credits" };
export default function ImageCreditsPage() {
  const photos = imageRegistry.filter(record => record.kind === "photograph" && isDisplayApproved(record));
  return <div className="page narrow"><h1>Photo credits and licenses</h1>
    <p className="muted">These photographs illustrate activities. They do not depict CommunityHub events or imply endorsement by participants, photographers, venues or organizations.</p>
    {photos.map(photo => <section className="card card-pad" key={photo.id} style={{ marginTop: 16 }}>
      <h2>{categoryForType(photo.usage).label}</h2>
      <p><a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer">Original photograph</a> — {photo.photographer}</p>
      <p><a href={photo.licenseUrl ?? (photo.license === "Pexels License" ? "https://www.pexels.com/license/" : "https://unsplash.com/license")} target="_blank" rel="noopener noreferrer">{photo.license}</a></p>
      <p>{photo.creditNotice ?? "Resized and compressed as WebP; cropped to fit the display. Attribution is provided voluntarily."}</p>
      <p><a href={photo.filename} download>Download the locally served image</a></p>
    </section>)}
  </div>;
}
