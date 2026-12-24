declare module 'piexifjs' {
  export interface ExifData {
    '0th': Record<number, unknown>;
    Exif: Record<number, unknown>;
    GPS: Record<number, unknown>;
    Interop: Record<number, unknown>;
    '1st': Record<number, unknown>;
    thumbnail: string | null;
  }

  export const ImageIFD: {
    ImageDescription: number;
    Artist: number;
    Copyright: number;
    XPTitle: number;
    XPComment: number;
    XPAuthor: number;
    XPKeywords: number;
    XPSubject: number;
    Rating: number;
    RatingPercent: number;
    [key: string]: number;
  };

  export function load(data: string): ExifData;
  export function dump(exif: ExifData): string;
  export function insert(exifBytes: string, imageData: string): string;
}
