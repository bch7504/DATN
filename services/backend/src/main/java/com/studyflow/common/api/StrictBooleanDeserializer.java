package com.studyflow.common.api;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.deser.std.StdDeserializer;
import java.io.IOException;

/** Accepts JSON booleans only for permission fields; never coerces numbers or strings into grants. */
public final class StrictBooleanDeserializer extends StdDeserializer<Boolean> {
    /** Args: none. Output: Boolean deserializer; errors: none. */
    public StrictBooleanDeserializer() { super(Boolean.class); }

    /** Args: JSON parser and context. Input: boolean token. Output: Boolean; null uses Jackson default.
     * Errors: IOException/mismatched input for every non-boolean token, handled as HTTP 422 by Java. */
    @Override public Boolean deserialize(JsonParser parser,DeserializationContext context) throws IOException {
        if (parser.hasToken(JsonToken.VALUE_TRUE)) return true;
        if (parser.hasToken(JsonToken.VALUE_FALSE)) return false;
        throw com.fasterxml.jackson.databind.exc.InvalidFormatException.from(parser,
                "aiEnabled must be a JSON boolean",null,Boolean.class);
    }
}
