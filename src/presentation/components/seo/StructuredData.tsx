import React from 'react';
import {
  generateSchemaGraph,
  type SchemaGraphOptions,
  type JsonLdGraph,
} from '@/infrastructure/seo/schemaGraph';
import { serializeSafeJsonLd } from '@/infrastructure/seo/safe-json-ld';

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
  const jsonLdString = serializeSafeJsonLd(graph);

  return (
    <script
      id="structured-data-jsonld"
      type="application/ld+json"
      nonce={nonce}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: jsonLdString }}
    />
  );
};
