import React from 'react';
import {
  generateSchemaGraph,
  type SchemaGraphOptions,
  type JsonLdGraph,
} from '@/infrastructure/seo/schemaGraph';

export interface StructuredDataProps extends SchemaGraphOptions {
  customGraph?: JsonLdGraph;
  nonce?: string;
}

export const StructuredData: React.FC<StructuredDataProps> = ({
  customGraph,
  nonce,
  ...options
}) => {
  const graph = customGraph || generateSchemaGraph(options);

  const jsonLdString = JSON.stringify(graph).replace(/</g, '\\u003c');

  return (
    <script
      id="structured-data-jsonld"
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: jsonLdString }}
    />
  );
};
