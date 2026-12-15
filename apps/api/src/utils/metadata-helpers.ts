import { Result } from 'url-metadata';

type MetaProperty = 'url' | 'title' | 'description' | 'author' | 'image';

type TLinkMetaData = Pick<Result, MetaProperty> & { keywords: string[] };

class LinkMetaData implements TLinkMetaData {
  public url: string = '';
  public title: string = '';
  public description: string = '';
  public author: string = '';
  public image: string = '';
  public keywords: string[] = [];

  constructor(data: Record<string, string>) {
    Object.keys(this).forEach((key) => {
      if (key in data) {
        if (key === 'keywords') {
          this.keywords = data.keywords ? data.keywords.split(',').map((k) => k.trim()) : [];
        } else {
          Object.assign(this, { [key]: data[key] });
        }
      }
    });
  }
}

/**
 * Processes and transforms metadata from the provided data object to create a new instance of LinkMetaData.
 *
 * @param {Result & { [x: string]: string }} data - An object that extends the Result type and contains additional string-keyed properties. This object serves as the source data for the metadata transformation.
 * @returns {LinkMetaData} - A new instance of LinkMetaData populated with processed metadata derived from the input data object.
 */
export const model_metadata = (data: Record<string, string>): LinkMetaData => {
  return new LinkMetaData(data);
};
